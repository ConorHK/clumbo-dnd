import type { MonsterData } from "./content";
import type { Character, Item } from "./types";

export interface Shown {
  status: boolean;
  type: boolean;
  weaknesses: boolean;
}

export interface Enemy {
  id: string;
  name: string;
  stats: MonsterData;
  hp: number;
  conditions: string[];
  description?: string;
  notes?: string;
  shown?: Shown;
  hidden?: boolean;
  ally?: boolean;
  loot: Item[];
  gold: number;
}

interface Mark {
  charId: string;
  enemyId: string;
  feature: string;
}

export interface Slot {
  id: string;
  kind: "char" | "enemy";
  name: string;
  init: number;
}

export interface Encounter {
  id: string;
  campaignId: string;
  name: string;
  state: "draft" | "open" | "done";
  enemies: Enemy[];
  updatedAt: number;
  shown?: Shown;
  marks: Mark[];
  order?: Slot[];
  turn?: string;
}

export type Act =
  | { kind: "mark"; charId: string; enemyId: string }
  | { kind: "unmark"; charId: string }
  | { kind: "loot"; charId: string; enemyId: string; itemId?: string; gold?: boolean }
  | { kind: "init"; charId: string; init: number };

export type Status = "Healthy" | "Bloodied" | "Near death" | "Defeated";

export interface Weaknesses {
  resist: string[];
  immune: string[];
  vulnerable: string[];
  conditionImmune: string[];
}

export interface EnemyView {
  id: string;
  name: string;
  status?: Status;
  defeated: boolean;
  type?: string;
  description?: string;
  conditions: string[];
  weaknesses?: Weaknesses;
  revealedBy?: string;
  loot?: Item[];
  gold?: number;
}

export interface SlotView {
  id: string;
  name: string;
  init: number;
  enemy: boolean;
  ally?: boolean;
  defeated: boolean;
}

export interface EncounterView {
  id: string;
  campaignId: string;
  name: string;
  enemies: EnemyView[];
  allies: EnemyView[];
  order: SlotView[];
  turn?: string;
}

export const validInit = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= -10 && (n as number) <= 99;

export function placeSlot(order: Slot[], slot: Slot): Slot[] {
  const rest = order.filter((x) => x.id !== slot.id);
  const at = rest.findIndex((x) => x.init < slot.init);
  return at < 0 ? [...rest, slot] : [...rest.slice(0, at), slot, ...rest.slice(at)];
}

export function nextTurn(order: SlotView[], turn: string | undefined): string | undefined {
  const at = order.findIndex((x) => x.id === turn);
  return [...order.slice(at + 1), ...order.slice(0, at + 1)].find((x) => !x.defeated)?.id;
}

export function orderView(e: Encounter, dm: boolean): SlotView[] {
  return (e.order ?? []).flatMap((s): SlotView[] => {
    if (s.kind === "char") return [{ id: s.id, name: s.name, init: s.init, enemy: false, defeated: false }];
    const x = e.enemies.find((y) => y.id === s.id);
    if (!x || (x.hidden && !dm)) return [];
    return [{ id: s.id, name: x.name, init: s.init, enemy: !x.ally, ...(x.ally ? { ally: true } : {}), defeated: x.hp <= 0 }];
  });
}

const DEFAULT_SHOWN: Shown = { status: true, type: true, weaknesses: false };

export const shownOf = (e: Encounter, x?: Enemy): Shown => e.shown ?? x?.shown ?? e.enemies.find((y) => y.shown)?.shown ?? DEFAULT_SHOWN;

export function statusOf(hp: number, max: number): Status {
  if (hp <= 0) return "Defeated";
  if (hp <= max / 4) return "Near death";
  if (hp <= max / 2) return "Bloodied";
  return "Healthy";
}

const REVEALERS = [
  {
    feature: "Hunter's Lore",
    needs: "hunters-mark",
    hint: "While your Hunter's Mark is on a creature, you know its immunities, resistances and vulnerabilities.",
  },
  { feature: "Know Your Enemy", hint: "Learn a creature's immunities, resistances and vulnerabilities." },
] as const;

export const revealerOf = (c: Character) => REVEALERS.find((r) => c.features.some((f) => f.name.toLowerCase() === r.feature.toLowerCase()));

const weaknessesOf = (m: MonsterData): Weaknesses => ({
  resist: m.resist,
  immune: m.immune,
  vulnerable: m.vulnerable,
  conditionImmune: m.conditionImmune,
});

export function playerView(e: Encounter, myChars: string[]): EncounterView {
  const enemies = e.enemies
    .filter((x) => !x.hidden && !x.ally)
    .map((x): EnemyView => {
      const status = statusOf(x.hp, x.stats.hp);
      const defeated = status === "Defeated";
      const mark = e.marks.find((m) => m.enemyId === x.id && myChars.includes(m.charId));
      const v: EnemyView = { id: x.id, name: x.name, defeated, conditions: x.conditions };
      const shown = shownOf(e, x);
      if (shown.status || defeated) v.status = status;
      if (shown.type) v.type = `${x.stats.size} ${x.stats.type}`;
      if (x.description) v.description = x.description;
      if (shown.weaknesses || mark) v.weaknesses = weaknessesOf(x.stats);
      if (mark && !shown.weaknesses) v.revealedBy = mark.feature;
      if (defeated) {
        v.loot = x.loot;
        v.gold = x.gold;
      }
      return v;
    });
  const allies = e.enemies
    .filter((x) => !x.hidden && x.ally)
    .map((x): EnemyView => {
      const status = statusOf(x.hp, x.stats.hp);
      const v: EnemyView = { id: x.id, name: x.name, status, defeated: status === "Defeated", conditions: x.conditions };
      if (x.description) v.description = x.description;
      return v;
    });
  const order = orderView(e, false);
  const turn = order.some((s) => s.id === e.turn) ? e.turn : undefined;
  return { id: e.id, campaignId: e.campaignId, name: e.name, enemies, allies, order, ...(turn ? { turn } : {}) };
}

export function enemiesFrom(m: MonsterData, count: number, taken: string[]): Enemy[] {
  const out: Enemy[] = [];
  let n = 1;
  while (out.length < count) {
    const name = count === 1 && !taken.includes(m.name) ? m.name : `${m.name} ${n}`;
    n++;
    if (taken.includes(name)) continue;
    taken.push(name);
    out.push({
      id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
      name,
      stats: structuredClone(m),
      hp: m.hp,
      conditions: [],
      loot: [],
      gold: 0,
    });
  }
  return out;
}

export const blankMonster = (): MonsterData => ({
  id: "custom",
  name: "",
  size: "Medium",
  type: "humanoid",
  ac: 12,
  hp: 10,
  speed: "30 ft.",
  abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  cr: 0,
  resist: [],
  immune: [],
  vulnerable: [],
  conditionImmune: [],
  traits: [],
  actions: [],
});

export const diceOnly = (text: string) => text.replace(/\b\d+ \((\d+d\d+(?: ?[+-] ?\d+)?)\)/g, "$1");
