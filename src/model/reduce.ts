import type { Character, Ev, Item, Spell, TextField } from "./types";
import type { ActiveEffect } from "./effects";
import { resourcesOf } from "./resources";

export interface SheetState {
  hp: number;
  temp: number;
  slotsUsed: number[];
  hitDiceUsed: number;
  resUsed: Record<string, number>;
  death: { ok: number; fail: number };
  items: Item[];
  gold: number;
  concentration: string | null;
  portrait: string | null;
  spells: Spell[];
  prepared: string[];
  text: Record<TextField, string>;
  effects: ActiveEffect[];
  exhaustion: number;
  inspiration: boolean;
}

export const initial = (c: Character): SheetState => ({
  hp: c.maxHp,
  temp: 0,
  slotsUsed: c.slots.map(() => 0),
  hitDiceUsed: 0,
  resUsed: {},
  death: { ok: 0, fail: 0 },
  items: c.items,
  gold: c.gold,
  concentration: null,
  portrait: null,
  spells: c.spells,
  prepared: c.prepared ?? c.spells.filter((x) => x.level > 0 && !x.alwaysPrepared).map((x) => x.id),
  text: { backstory: c.backstory, notes: "" },
  effects: [],
  exhaustion: 0,
  inspiration: false,
});

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function useSlot(c: Character, used: number[], level: number, delta: number) {
  const i = level - 1;
  const next = [...used];
  next[i] = clamp((next[i] ?? 0) + delta, 0, c.slots[i] ?? 0);
  return next;
}

export function apply(c: Character, s: SheetState, e: Ev): SheetState {
  switch (e.t) {
    case "damage": {
      const fromTemp = Math.min(s.temp, e.n);
      const hp = Math.max(0, s.hp - (e.n - fromTemp));
      return { ...s, temp: s.temp - fromTemp, hp };
    }
    case "heal": {
      const death = s.hp === 0 ? { ok: 0, fail: 0 } : s.death;
      return { ...s, hp: Math.min(c.maxHp, s.hp + e.n), death };
    }
    case "temp":
      return { ...s, temp: Math.max(s.temp, e.n) };
    case "slot":
      return { ...s, slotsUsed: useSlot(c, s.slotsUsed, e.level, e.delta) };
    case "cast": {
      const spell = s.spells.find((x) => x.id === e.spellId);
      const slotsUsed = e.slot ? useSlot(c, s.slotsUsed, e.slot, 1) : s.slotsUsed;
      const concentration = spell?.concentration ? spell.id : s.concentration;
      const next = { ...s, slotsUsed, concentration };
      return e.free ? apply(c, next, { t: "resource", id: e.free, delta: 1 }) : next;
    }
    case "drop":
      return { ...s, concentration: null };
    case "resource": {
      const r = resourcesOf(c).find((x) => x.id === e.id);
      if (!r) return s;
      const used = clamp((s.resUsed[r.id] ?? 0) + e.delta, 0, r.max);
      return { ...s, resUsed: { ...s.resUsed, [r.id]: used } };
    }
    case "shortRest": {
      const resUsed = { ...s.resUsed };
      for (const r of resourcesOf(c)) if (r.recharge === "short") resUsed[r.id] = 0;
      return {
        ...s,
        hp: Math.min(c.maxHp, s.hp + e.healed),
        hitDiceUsed: Math.min(c.level, s.hitDiceUsed + e.spent),
        resUsed,
      };
    }
    case "longRest":
      return {
        ...s,
        hp: c.maxHp,
        temp: 0,
        slotsUsed: c.slots.map(() => 0),
        hitDiceUsed: Math.max(0, s.hitDiceUsed - Math.max(1, Math.floor(c.level / 2))),
        resUsed: {},
        death: { ok: 0, fail: 0 },
        concentration: null,
        exhaustion: Math.max(0, s.exhaustion - 1),
      };
    case "deathSave": {
      const death = e.ok
        ? { ...s.death, ok: Math.min(3, s.death.ok + 1) }
        : { ...s.death, fail: Math.min(3, s.death.fail + 1) };
      return { ...s, death };
    }
    case "itemAdd":
      return { ...s, items: [...s.items, e.item] };
    case "itemQty":
      return { ...s, items: s.items.map((i) => (i.id === e.id ? { ...i, qty: Math.max(0, e.qty) } : i)) };
    case "itemEquip": {
      const target = s.items.find((i) => i.id === e.id);
      // Only one body armor and one shield can be worn at a time.
      const slot = target?.kind === "armor" || target?.kind === "shield" ? target.kind : null;
      const items = s.items.map((i) => {
        if (i.id === e.id) return { ...i, equipped: e.on };
        if (e.on && slot && i.kind === slot && i.equipped) return { ...i, equipped: false };
        return i;
      });
      return { ...s, items };
    }
    case "itemUpdate":
      return { ...s, items: s.items.map((i) => (i.id === e.item.id ? e.item : i)) };
    case "itemRemove":
      return { ...s, items: s.items.filter((i) => i.id !== e.id) };
    case "gold":
      return { ...s, gold: Math.max(0, s.gold + e.delta) };
    case "portrait":
      return { ...s, portrait: e.data };
    case "prepare": {
      const rest = s.prepared.filter((id) => id !== e.spellId);
      return { ...s, prepared: e.on ? [...rest, e.spellId] : rest };
    }
    case "text":
      return { ...s, text: { ...s.text, [e.field]: e.value } };
    case "learn":
      if (s.spells.some((x) => x.id === e.spell.id)) return s;
      return { ...s, spells: [...s.spells, e.spell] };
    case "forget":
      return {
        ...s,
        spells: s.spells.filter((x) => x.id !== e.spellId),
        prepared: s.prepared.filter((id) => id !== e.spellId),
        concentration: s.concentration === e.spellId ? null : s.concentration,
      };
    case "effectAdd":
      return { ...s, effects: [...s.effects, e.effect] };
    case "effectRemove":
      return { ...s, effects: s.effects.filter((x) => x.id !== e.id) };
    case "exhaustion":
      return { ...s, exhaustion: clamp(e.level, 0, 6) };
    case "inspiration":
      return { ...s, inspiration: e.on };
  }
}

export const derive = (c: Character, evs: Ev[]) => evs.reduce((s, e) => apply(c, s, e), initial(c));

export function describe(c: Character, e: Ev, s?: SheetState): string {
  const spellName = (id: string) => (s?.spells ?? c.spells).find((x) => x.id === id)?.name ?? "spell";
  switch (e.t) {
    case "damage":
      return `Took ${e.n} damage`;
    case "heal":
      return `Healed ${e.n}`;
    case "temp":
      return `${e.n} temp HP`;
    case "slot":
      return e.delta > 0 ? `Used level ${e.level} slot` : `Restored level ${e.level} slot`;
    case "cast": {
      const name = spellName(e.spellId);
      if (e.free) return `Cast ${name} (free)`;
      return e.slot ? `Cast ${name} (level ${e.slot})` : `Cast ${name}`;
    }
    case "drop":
      return "Dropped concentration";
    case "resource": {
      const name = resourcesOf(c).find((x) => x.id === e.id)?.name ?? "resource";
      return e.delta > 0 ? `Used ${name}` : `Restored ${name}`;
    }
    case "shortRest":
      return `Short rest, healed ${e.healed}`;
    case "longRest":
      return "Long rest";
    case "deathSave":
      return e.ok ? "Death save passed" : "Death save failed";
    case "itemAdd":
      return `Added ${e.item.name}`;
    case "itemQty":
      return "Quantity changed";
    case "itemEquip":
      return `${e.on ? "Equipped" : "Unequipped"} ${e.name ?? "item"}`;
    case "itemUpdate":
      return `Updated ${e.item.name}`;
    case "itemRemove":
      return "Item removed";
    case "gold":
      return e.delta > 0 ? `Gained ${e.delta} gp` : `Spent ${-e.delta} gp`;
    case "portrait":
      return "Portrait updated";
    case "prepare": {
      const name = spellName(e.spellId);
      return `${e.on ? "Prepared" : "Unprepared"} ${name}`;
    }
    case "text":
      return e.field === "backstory" ? "Backstory saved" : "Notes saved";
    case "learn":
      return `Added ${e.spell.name}`;
    case "forget":
      return `Removed ${e.name}`;
    case "effectAdd":
      return `${e.effect.def.name} added`;
    case "effectRemove":
      return `${e.name} removed`;
    case "exhaustion":
      return e.level ? `Exhaustion level ${e.level}` : "Exhaustion cleared";
    case "inspiration":
      return e.on ? "Gained Heroic Inspiration" : "Used Heroic Inspiration";
  }
}
