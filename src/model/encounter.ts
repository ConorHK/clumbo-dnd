import type { MonsterData } from "./content";
import type { Character, Item } from "./types";

// What players may see about one enemy; stats are never in this list.
export interface Shown {
  status: boolean;
  type: boolean;
  weaknesses: boolean;
}

export interface Enemy {
  id: string;
  // The tracking name, like "Goblin 2".
  name: string;
  stats: MonsterData;
  hp: number;
  conditions: string[];
  // Text the players see, like what the creature looks like.
  description?: string;
  // DM-only notes.
  notes?: string;
  // Older encounters kept this per enemy; the encounter-wide setting wins.
  shown?: Shown;
  // Hidden enemies stay off the player view until the DM reveals them.
  hidden?: boolean;
  loot: Item[];
  gold: number;
}

export interface Mark {
  charId: string;
  enemyId: string;
  feature: string;
}

export interface Encounter {
  id: string;
  campaignId: string;
  name: string;
  state: "draft" | "open" | "done";
  enemies: Enemy[];
  updatedAt: number;
  // What players see about every enemy.
  shown?: Shown;
  // Written by players through the act route; a DM save keeps the server copy.
  marks: Mark[];
}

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
  // Which feature revealed the weaknesses, when the DM did not.
  revealedBy?: string;
  loot?: Item[];
  gold?: number;
}

export interface EncounterView {
  id: string;
  campaignId: string;
  name: string;
  enemies: EnemyView[];
}

export const DEFAULT_SHOWN: Shown = { status: true, type: true, weaknesses: false };

export const shownOf = (e: Encounter, x?: Enemy): Shown => e.shown ?? x?.shown ?? e.enemies.find((y) => y.shown)?.shown ?? DEFAULT_SHOWN;

export function statusOf(hp: number, max: number): Status {
  if (hp <= 0) return "Defeated";
  if (hp <= max / 4) return "Near death";
  if (hp <= max / 2) return "Bloodied";
  return "Healthy";
}

// Features that tell a player an enemy's immunities, resistances and vulnerabilities.
export const REVEALERS = [
  { feature: "Hunter's Lore", needs: "hunters-mark", hint: "While your Hunter's Mark is on a creature, you know its immunities, resistances and vulnerabilities." },
  { feature: "Know Your Enemy", hint: "Learn a creature's immunities, resistances and vulnerabilities." },
] as const;

export const revealerOf = (c: Character) =>
  REVEALERS.find((r) => c.features.some((f) => f.name.toLowerCase() === r.feature.toLowerCase()));

const weaknessesOf = (m: MonsterData): Weaknesses => ({
  resist: m.resist,
  immune: m.immune,
  vulnerable: m.vulnerable,
  conditionImmune: m.conditionImmune,
});

// The only shape of an encounter that leaves the server for players.
export function playerView(e: Encounter, myChars: string[]): EncounterView {
  const enemies = e.enemies
    .filter((x) => !x.hidden)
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
  return { id: e.id, campaignId: e.campaignId, name: e.name, enemies };
}

// Monsters have their stats copied in, so the DM can change one enemy without touching the source.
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

// Drops the average before rolled dice, so "5 (1d6 + 2)" reads "1d6 + 2".
export const diceOnly = (text: string) => text.replace(/\b\d+ \((\d+d\d+(?: ?[+-] ?\d+)?)\)/g, "$1");
