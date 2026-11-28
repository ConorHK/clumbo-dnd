import { db, getMeta, setMeta } from "./db";
import type { Character, SyncRequest, SyncResponse } from "./types";

export type SyncStatus = "synced" | "syncing" | "offline";

let status: SyncStatus = "syncing";
const listeners = new Set<() => void>();

function setStatus(s: SyncStatus) {
  status = s;
  listeners.forEach((f) => f());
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

export async function syncNow() {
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
  } catch {
    setStatus("offline");
    scheduleSync(5000);
  } finally {
    running = false;
  }
}

async function syncOnce() {
  const cursor = await getMeta("cursor", 0);
  const pendingIds = await getMeta<string[]>("pendingChars", []);
  const characters = (await db.characters.bulkGet(pendingIds)).filter((c): c is Character => !!c);
  const sent = await db.log.where("synced").equals(0).toArray();

  const body: SyncRequest = { cursor, characters, events: sent.map(({ synced, ...r }) => r) };
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`sync failed: ${res.status}`);
  const data: SyncResponse = await res.json();

  await db.transaction("rw", db.log, db.characters, db.meta, async () => {
    for (const r of sent) {
      const cur = await db.log.get(r.id);
      if (cur && cur.deleted === r.deleted) await db.log.update(r.id, { synced: 1 });
    }
    for (const r of data.events) {
      const cur = await db.log.get(r.id);
      // A local undo made during the request wins until it is pushed.
      if (cur && cur.deleted > r.deleted) continue;
      await db.log.put({ ...r, synced: 1 });
    }
    await db.characters.bulkPut(data.characters);
    const still = (await getMeta<string[]>("pendingChars", [])).filter((id) => !pendingIds.includes(id));
    await setMeta("pendingChars", still);
    await setMeta("cursor", data.cursor);
  });
}

export function startSync() {
  syncNow();
  const stream = new EventSource("/api/stream");
  stream.onmessage = () => scheduleSync(0);
  stream.onopen = () => scheduleSync(0);
  window.addEventListener("online", () => scheduleSync(0));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleSync(0);
  });
  setInterval(() => scheduleSync(0), 30000);
}
