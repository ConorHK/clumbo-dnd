import { db, getMeta, setMeta } from "./db";
import { markSignedOut } from "./auth";
import type { Campaign, Character, LibraryItem, SyncRequest, SyncResponse } from "./types";

type SyncStatus = "synced" | "syncing" | "offline" | "signedOut";

class SignedOut extends Error {}

let status: SyncStatus = "syncing";
const listeners = new Set<() => void>();

function setStatus(s: SyncStatus) {
  status = s;
  for (const f of listeners) f();
}

export const syncStore = {
  get: () => status,
  subscribe: (f: () => void) => {
    listeners.add(f);
    return () => listeners.delete(f);
  },
};

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export function scheduleSync(ms = 100) {
  clearTimeout(timer);
  timer = setTimeout(syncNow, ms);
}

async function syncNow() {
  if (running) {
    again = true;
    return;
  }
  running = true;
  setStatus("syncing");
  try {
    do {
      again = false;
      await syncOnce();
    } while (again);
    setStatus("synced");
  } catch (e) {
    if (e instanceof SignedOut) {
      markSignedOut();
      setStatus("signedOut");
    } else {
      setStatus("offline");
      scheduleSync(5000);
    }
  } finally {
    running = false;
  }
}

async function syncOnce() {
  const cursor = await getMeta("cursor", 0);
  const pendingIds = await getMeta<string[]>("pendingChars", []);
  const characters = (await db.characters.bulkGet(pendingIds)).filter((c): c is Character => !!c);
  const sent = await db.log.where("synced").equals(0).toArray();
  const pendingLib = await getMeta<string[]>("pendingLibrary", []);
  const library = (await db.library.bulkGet(pendingLib)).filter((l): l is LibraryItem => !!l);
  const pendingCamp = await getMeta<string[]>("pendingCampaigns", []);
  const campaigns = (await db.campaigns.bulkGet(pendingCamp)).filter((x): x is Campaign => !!x);

  const scope = await getMeta("scope", "");
  const body: SyncRequest = { cursor, scope, characters, library, campaigns, events: sent.map(({ synced, ...r }) => r) };
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401) throw new SignedOut();
  if (!res.ok) throw new Error(`sync failed: ${res.status}`);
  const data: SyncResponse = await res.json();

  await db.transaction("rw", [db.log, db.characters, db.library, db.campaigns, db.meta], async () => {
    for (const r of sent) {
      const cur = await db.log.get(r.id);
      if (cur && cur.deleted === r.deleted) await db.log.update(r.id, { synced: 1 });
    }
    const refusedDocs = new Set(data.rejected?.docs ?? []);
    const refusedEvents = data.rejected?.events ?? [];
    await db.log.bulkDelete(refusedEvents);
    for (const id of refusedDocs) {
      const kept = [...data.characters, ...data.campaigns, ...data.library].some((d) => d.id === id);
      if (!kept) await Promise.all([db.characters.delete(id), db.campaigns.delete(id), db.library.delete(id)]);
    }
    if (data.reset) await dropHidden(data);
    if (refusedEvents.length || refusedDocs.size) {
      window.dispatchEvent(new CustomEvent("clumbo:refused", { detail: refusedEvents.length + refusedDocs.size }));
    }
    for (const r of data.events) {
      const cur = await db.log.get(r.id);
      if (cur && cur.deleted > r.deleted) continue;
      await db.log.put({ ...r, synced: 1 });
    }
    await db.characters.bulkPut(data.characters);
    for (const l of data.library) {
      const cur = await db.library.get(l.id);
      if (!cur || cur.updatedAt <= l.updatedAt || refusedDocs.has(l.id)) await db.library.put(l);
    }
    const libLeft = (await getMeta<string[]>("pendingLibrary", [])).filter((id) => !pendingLib.includes(id));
    await setMeta("pendingLibrary", libLeft);
    for (const x of data.campaigns) {
      const cur = await db.campaigns.get(x.id);
      if (!cur || cur.updatedAt <= x.updatedAt || refusedDocs.has(x.id)) await db.campaigns.put(x);
    }
    const campLeft = (await getMeta<string[]>("pendingCampaigns", [])).filter((id) => !pendingCamp.includes(id));
    await setMeta("pendingCampaigns", campLeft);
    const still = (await getMeta<string[]>("pendingChars", [])).filter((id) => !pendingIds.includes(id));
    await setMeta("pendingChars", still);
    await setMeta("cursor", data.cursor);
    await setMeta("scope", data.scope);
  });
}

async function dropHidden(data: SyncResponse) {
  const keep = (docs: { id: string }[], pending: string[]) => new Set([...docs.map((d) => d.id), ...pending]);
  const chars = keep(data.characters, await getMeta<string[]>("pendingChars", []));
  const camps = keep(data.campaigns, await getMeta<string[]>("pendingCampaigns", []));
  const lib = keep(data.library, await getMeta<string[]>("pendingLibrary", []));
  const events = new Set(data.events.map((e) => e.id));
  await db.characters.filter((c) => !chars.has(c.id)).delete();
  await db.campaigns.filter((c) => !camps.has(c.id)).delete();
  await db.library.filter((l) => !lib.has(l.id)).delete();
  await db.log.filter((r) => r.synced === 1 && !events.has(r.id)).delete();
}

let started = false;

export function startSync() {
  if (started) return;
  started = true;
  syncNow();
  const stream = new EventSource("/api/stream");
  stream.onmessage = () => scheduleSync(0);
  stream.onopen = () => {
    scheduleSync(0);
    window.dispatchEvent(new CustomEvent("clumbo:encounter", { detail: "*" }));
    window.dispatchEvent(new CustomEvent("clumbo:maps", { detail: "*" }));
  };
  stream.addEventListener("maps", (e) => window.dispatchEvent(new CustomEvent("clumbo:maps", { detail: e.data })));
  stream.addEventListener("encounter", (e) => window.dispatchEvent(new CustomEvent("clumbo:encounter", { detail: e.data })));
  window.addEventListener("online", () => scheduleSync(0));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleSync(0);
  });
  setInterval(() => scheduleSync(0), 30000);
}
