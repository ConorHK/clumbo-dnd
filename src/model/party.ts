import type { Ev, Item } from "./types";

export interface PartyState {
  items: Item[];
  gold: number;
}

// The group inventory uses the shared event log with the campaign id as its owner.
export function deriveParty(evs: Ev[]): PartyState {
  return evs.reduce<PartyState>(
    (s, e) => {
      switch (e.t) {
        case "itemAdd":
          return { ...s, items: [...s.items, e.item] };
        case "itemQty":
          return { ...s, items: s.items.map((i) => (i.id === e.id ? { ...i, qty: Math.max(0, e.qty) } : i)) };
        case "itemUpdate":
          return { ...s, items: s.items.map((i) => (i.id === e.item.id ? e.item : i)) };
        case "itemRemove":
          return { ...s, items: s.items.filter((i) => i.id !== e.id) };
        case "gold":
          return { ...s, gold: Math.max(0, s.gold + e.delta) };
        default:
          return s;
      }
    },
    { items: [], gold: 0 },
  );
}
