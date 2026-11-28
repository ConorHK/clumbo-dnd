import Dexie, { type Table } from "dexie";
import type { Character, Ev, EventRow } from "./types";
import { sample } from "./sample";

class Store extends Dexie {
  characters!: Table<Character, string>;
  events!: Table<EventRow, number>;

  constructor() {
    super("clumbo");
    this.version(1).stores({ characters: "id", events: "++seq, charId" });
  }
}

export const db = new Store();

// crypto.randomUUID only exists in secure contexts, and dev runs over plain http.
export function uid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export const push = (charId: string, ev: Ev) =>
  db.events.add({ id: uid(), charId, ts: Date.now(), ev });

export async function undoLast(charId: string) {
  const last = await db.events.where("charId").equals(charId).last();
  if (last?.seq !== undefined) await db.events.delete(last.seq);
  return last;
}

export async function seed() {
  if ((await db.characters.count()) === 0) await db.characters.put(sample);
}
