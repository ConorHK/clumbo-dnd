import { useEffect, useState } from "react";
import type { Ability, ItemTemplate, Skill, Spell } from "./types";

// Pack gear carries a count, such as 20 arrows.
export type PackItem = ItemTemplate & { qty?: number };

export interface ClassLevel {
  level: number;
  profBonus: number;
  // Ids into ContentPack.features gained at this level.
  features: string[];
  // Slots per spell level, index 0 is 1st level; empty for non-casters.
  slots: number[];
  cantrips?: number;
  prepared?: number;
}

export interface ClassData {
  id: string;
  name: string;
  hitDie: number;
  saves: Ability[];
  skillChoices: { count: number; from: Skill[] };
  armor: string[];
  weapons: string[];
  tools: string[];
  spellcasting?: { ability: Ability };
  subclassLevel: number;
  // Exactly 20 entries, levels 1 to 20.
  levels: ClassLevel[];
  startingEquipment: PackItem[];
  startingGold: number;
}

export interface FeatureData {
  id: string;
  name: string;
  className: string;
  subclass?: string;
  level: number;
  text: string;
}

export interface SubclassData {
  id: string;
  name: string;
  className: string;
  text: string;
}

export interface SpeciesData {
  id: string;
  name: string;
  size: string;
  speed: number;
  traits: SpeciesTrait[];
  // Lineage or ancestry options; the player picks one.
  lineages?: { id: string; name: string; traits: SpeciesTrait[] }[];
}

export interface SpeciesTrait {
  name: string;
  text: string;
  // Character level that unlocks the trait, when above 1.
  level?: number;
}

export interface BackgroundData {
  id: string;
  name: string;
  // The three abilities a background lets you raise (+2/+1 or +1/+1/+1).
  abilities: Ability[];
  skills: Skill[];
  tool?: string;
  feat?: string;
  equipment: PackItem[];
  gold: number;
}

export interface FeatData {
  id: string;
  name: string;
  category: string;
  text: string;
}

export interface MonsterBlock {
  name: string;
  text: string;
}

export interface MonsterData {
  id: string;
  name: string;
  size: string;
  type: string;
  alignment?: string;
  ac: number;
  hp: number;
  hitDice?: string;
  speed: string;
  abilities: Record<Ability, number>;
  cr: number;
  xp?: number;
  saves?: string;
  skills?: string;
  senses?: string;
  languages?: string;
  resist: string[];
  immune: string[];
  vulnerable: string[];
  conditionImmune: string[];
  traits: MonsterBlock[];
  actions: MonsterBlock[];
  bonusActions?: MonsterBlock[];
  reactions?: MonsterBlock[];
  legendary?: MonsterBlock[];
}

// A content pack bundles rules content from one source; imported expansions use the same shape.
export interface ContentPack {
  id: string;
  name: string;
  attribution: string;
  spells: Spell[];
  classes?: ClassData[];
  features?: FeatureData[];
  subclasses?: SubclassData[];
  species?: SpeciesData[];
  backgrounds?: BackgroundData[];
  feats?: FeatData[];
  monsters?: MonsterData[];
  // Magic items and gear, matched to characters' items by name.
  items?: ItemTemplate[];
}

const BUILT_IN = "/packs/srd-5.2.json";
// Monsters ship in their own file so player sheets never download them.
export const SRD_MONSTERS = "/packs/srd-5.2-monsters.json";

const cache = new Map<string, Promise<ContentPack | null>>();

function fetchPack(url: string) {
  if (!cache.has(url)) {
    const p = fetch(url).then((r) => (r.ok ? (r.json() as Promise<ContentPack>) : null), () => null);
    // A failed fetch should be retried next time rather than cached as missing.
    p.then((x) => x === null && cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url)!;
}

export const forgetPack = (id: string) => cache.delete(`/api/packs/${id}`);

export const SRD_ID = "srd-5.2";

export const loadPack = (id: string) => fetchPack(id === SRD_ID ? BUILT_IN : `/api/packs/${encodeURIComponent(id)}`);

// The built-in SRD pack plus any uploaded packs a campaign has switched on.
export async function loadPacks(ids: string[] = []) {
  const all = await Promise.all([fetchPack(BUILT_IN), ...ids.map((id) => fetchPack(`/api/packs/${encodeURIComponent(id)}`))]);
  return all.filter((p): p is ContentPack => !!p);
}

export function usePacks(ids: string[] = []) {
  const [packs, setPacks] = useState<ContentPack[] | null>(null);
  const key = [...new Set(ids)].sort().join(",");
  useEffect(() => {
    let alive = true;
    loadPacks(key ? key.split(",") : []).then(
      (p) => alive && setPacks(p),
      () => alive && setPacks([]),
    );
    return () => {
      alive = false;
    };
  }, [key]);
  return packs;
}

// SRD monsters plus monsters from the campaign's uploaded packs.
export function useMonsters(ids: string[] = []) {
  const packs = usePacks(ids);
  const [srd, setSrd] = useState<ContentPack | null>(null);
  useEffect(() => {
    fetchPack(SRD_MONSTERS).then(setSrd);
  }, []);
  if (!packs) return null;
  return [...(srd?.monsters ?? []), ...packs.flatMap((p) => p.monsters ?? [])].sort((a, b) => a.name.localeCompare(b.name));
}

export function spellsFor(packs: ContentPack[], className: string | null, maxLevel: number) {
  const cls = className?.toLowerCase();
  return packs
    .flatMap((p) => p.spells)
    .filter((s) => s.level <= maxLevel && (!cls || s.classes?.some((c) => c.toLowerCase() === cls)))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}
