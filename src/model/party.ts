import type { Ev, Item } from "./types";

export interface PartyState {
  items: Item[];
  gold: number;
}

export type StashEv = Extract<Ev, { t: "itemAdd" | "itemQty" | "itemUpdate" | "itemRemove" | "gold" }>;

export function applyStash(s: PartyState, e: StashEv): PartyState {
  switch (e.t) {
    case "itemAdd":
      return { items: [...s.items, e.item], gold: s.gold };
    case "itemQty":
      return { items: s.items.map((i) => (i.id === e.id ? { ...i, qty: Math.max(0, e.qty) } : i)), gold: s.gold };
    case "itemUpdate":
      return { items: s.items.map((i) => (i.id === e.item.id ? e.item : i)), gold: s.gold };
    case "itemRemove":
      return { items: s.items.filter((i) => i.id !== e.id), gold: s.gold };
    case "gold":
      return { items: s.items, gold: Math.max(0, s.gold + e.delta) };
  }
}

const isStash = (e: Ev): e is StashEv => ["itemAdd", "itemQty", "itemUpdate", "itemRemove", "gold"].includes(e.t);

export const deriveParty = (evs: Ev[]) => evs.filter(isStash).reduce(applyStash, { items: [], gold: 0 });
