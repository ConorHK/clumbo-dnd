import Dexie, { type Table } from "dexie";
import type { Campaign, Character, Ev, LibraryItem, LocalEvent } from "./types";
import { sample } from "./sample";

interface Meta {
  k: string;
  v: unknown;
}

class Store extends Dexie {
  characters!: Table<Character, string>;
  log!: Table<LocalEvent, string>;
  library!: Table<LibraryItem, string>;
  campaigns!: Table<Campaign, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super("clumbo");
    this.version(1).stores({ characters: "id", events: "++seq, charId" });
    this.version(2)
      .stores({ log: "id, [charId+ts], synced", meta: "k" })
      .upgrade(async (tx) => {
        const old = await tx.table("events").toArray();
        await tx.table("log").bulkPut(old.map(({ seq, ...r }) => ({ ...r, deleted: 0, synced: 0 })));
        const ids = await tx.table("characters").toCollection().primaryKeys();
        await tx.table("meta").put({ k: "pendingChars", v: ids });
      });
    this.version(3).stores({ events: null });
    this.version(4).stores({ library: "id" });
    this.version(5).stores({ campaigns: "id" });
  }
}

export const db = new Store();

// crypto.randomUUID only exists in secure contexts, and dev runs over plain http.
export function uid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function getMeta<T>(k: string, fallback: T): Promise<T> {
  return ((await db.meta.get(k))?.v as T | undefined) ?? fallback;
}

export const setMeta = (k: string, v: unknown) => db.meta.put({ k, v });

export async function push(charId: string, ev: Ev) {
  const id = uid();
  await db.log.add({ id, charId, ts: Date.now(), ev, deleted: 0, synced: 0 });
  return id;
}

export const undo = (id: string) => db.log.update(id, { deleted: 1, synced: 0 });

export async function undoLast(charId: string) {
  const rows = await db.log.where("[charId+ts]").between([charId, Dexie.minKey], [charId, Dexie.maxKey]).reverse().toArray();
  const last = rows.find((r) => !r.deleted);
  if (last) await undo(last.id);
  return last;
}

export const liveEvents = (charId: string) =>
  db.log
    .where("[charId+ts]")
    .between([charId, Dexie.minKey], [charId, Dexie.maxKey])
    .filter((r) => !r.deleted)
    .toArray();

export async function seed() {
  for (const c of [sample]) {
    const local = await db.characters.get(c.id);
    if (local && (local.rev ?? 0) >= (c.rev ?? 0)) continue;
    await db.characters.put(local?.owner ? { ...c, owner: local.owner } : c);
    const pending = await getMeta<string[]>("pendingChars", []);
    await setMeta("pendingChars", [...new Set([...pending, c.id])]);
  }
}

async function markPending(key: string, id: string) {
  const pending = await getMeta<string[]>(key, []);
  await setMeta(key, [...new Set([...pending, id])]);
}

export async function saveCampaign(c: Campaign) {
  await db.campaigns.put({ ...c, updatedAt: Date.now() });
  await markPending("pendingCampaigns", c.id);
}

export async function saveLibraryItem(item: LibraryItem) {
  await db.library.put({ ...item, updatedAt: Date.now() });
  await markPending("pendingLibrary", item.id);
}

export async function saveCharacter(c: Character) {
  await db.characters.put(c);
  await markPending("pendingChars", c.id);
}

export const liveCharacters = () => db.characters.filter((c) => !c.deleted).toArray();

export async function joinCampaign(campaignId: string, charId: string) {
  const c = await db.campaigns.get(campaignId);
  if (c && !c.members.includes(charId)) await saveCampaign({ ...c, members: [...c.members, charId] });
}
