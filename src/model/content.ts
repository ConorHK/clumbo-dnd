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
}

const PACKS = ["/packs/srd-5.1.json"];

let cache: Promise<ContentPack[]> | null = null;

export function loadPacks() {
  cache ??= Promise.all(PACKS.map((url) => fetch(url).then((r) => r.json() as Promise<ContentPack>)));
  return cache;
}

export function usePacks() {
  const [packs, setPacks] = useState<ContentPack[] | null>(null);
  useEffect(() => {
    loadPacks().then(setPacks, () => setPacks([]));
  }, []);
  return packs;
}

export function spellsFor(packs: ContentPack[], className: string | null, maxLevel: number) {
  const cls = className?.toLowerCase();
  return packs
    .flatMap((p) => p.spells)
    .filter((s) => s.level <= maxLevel && (!cls || s.classes?.some((c) => c.toLowerCase() === cls)))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}
