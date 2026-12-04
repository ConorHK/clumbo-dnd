import { useEffect, useState } from "react";
import type { Ability, ItemTemplate, Skill, Spell } from "./types";

export type PackItem = ItemTemplate & { qty?: number };

export interface ClassLevel {
  level: number;
  profBonus: number;
  features: string[];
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
  lineages?: { id: string; name: string; traits: SpeciesTrait[] }[];
}

export interface SpeciesTrait {
  name: string;
  text: string;
  level?: number;
}

export interface BackgroundData {
  id: string;
  name: string;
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
  items?: ItemTemplate[];
}

export interface PackInfo {
  id: string;
  name: string;
  attribution: string;
  counts: Record<string, number>;
  uploadedBy: string;
}

const SRD_MONSTERS = "/packs/srd-5.2-monsters.json";

const cache = new Map<string, Promise<ContentPack | null>>();

function fetchPack(url: string) {
  if (!cache.has(url)) {
    const p = fetch(url).then(
      (r) => (r.ok ? (r.json() as Promise<ContentPack>) : null),
      () => null,
    );
    p.then((x) => x === null && cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url)!;
}

export const SRD_ID = "srd-5.2";

const packUrl = (id: string) => (id === SRD_ID ? "/packs/srd-5.2.json" : `/api/packs/${encodeURIComponent(id)}`);

export const forgetPack = (id: string) => cache.delete(packUrl(id));

export const loadPack = (id: string) => fetchPack(packUrl(id));

async function loadPacks(ids: string[]) {
  const all = await Promise.all([...new Set([SRD_ID, ...ids])].map(loadPack));
  return all.filter((p): p is ContentPack => !!p);
}

export function usePacks(ids: string[] = []) {
  const [packs, setPacks] = useState<ContentPack[] | null>(null);
  const key = [...new Set(ids)].sort().join(",");
  useEffect(() => {
    let alive = true;
    loadPacks(key ? key.split(",") : []).then((p) => alive && setPacks(p));
    return () => {
      alive = false;
    };
  }, [key]);
  return packs;
}

export function useMonsters(ids: string[] = [], enabled = true) {
  const packs = usePacks(ids);
  const [srd, setSrd] = useState<ContentPack | null>(null);
  useEffect(() => {
    if (enabled) fetchPack(SRD_MONSTERS).then(setSrd);
  }, [enabled]);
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
