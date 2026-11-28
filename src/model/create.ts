import type { Ability, Character, Item, Skill } from "./types";
import type { BackgroundData, ClassData, ContentPack, PackItem, SpeciesData } from "./content";
import { featuresAt } from "./progression";
import { abilityMod, profBonus } from "./rules";

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

export interface Draft {
  name: string;
  classId: string;
  speciesId: string;
  backgroundId: string;
  lineageId?: string;
  // Base scores before the background bonus.
  scores: Record<Ability, number>;
  // +2/+1 picks one ability for each; +1/+1/+1 raises all three background abilities.
  bonusMode: "twoOne" | "threeOnes";
  plusTwo?: Ability;
  plusOne?: Ability;
  skills: Skill[];
}

export function finalScores(d: Draft, bg: BackgroundData | undefined) {
  const s = { ...d.scores };
  if (!bg) return s;
  if (d.bonusMode === "threeOnes") for (const a of bg.abilities) s[a] = Math.min(20, s[a] + 1);
  else {
    if (d.plusTwo) s[d.plusTwo] = Math.min(20, s[d.plusTwo] + 2);
    if (d.plusOne && d.plusOne !== d.plusTwo) s[d.plusOne] = Math.min(20, s[d.plusOne] + 1);
  }
  return s;
}

const toItems = (templates: PackItem[], prefix: string): Item[] =>
  templates.map(({ qty, ...t }, i) => ({
    ...t,
    id: `${prefix}${i + 1}`,
    qty: qty ?? 1,
    equipped: t.kind === "armor" || t.kind === "shield" || t.kind === "weapon",
  }));

export function buildCharacter(
  d: Draft,
  packs: ContentPack[],
  parts: { cls: ClassData; species: SpeciesData; bg: BackgroundData },
  ids: { id: string; owner?: string },
): Character {
  const { cls, species, bg } = parts;
  const abilities = finalScores(d, bg);
  const lvl1 = cls.levels[0]!;
  const feat = packs.flatMap((p) => p.feats ?? []).find((f) => f.name.toLowerCase() === bg.feat?.toLowerCase());
  const base: Character = {
    id: ids.id,
    rev: 1,
    ...(ids.owner && { owner: ids.owner }),
    name: d.name.trim(),
    race: species.name,
    className: cls.name,
    background: bg.name,
    level: 1,
    abilities,
    saveProfs: cls.saves,
    skillProfs: [...new Set([...bg.skills, ...d.skills])],
    skillExpertise: [],
    initBonus: 0,
    maxHp: Math.max(1, cls.hitDie + Math.floor((abilities.con - 10) / 2)),
    ac: 10 + Math.floor((abilities.dex - 10) / 2),
    speed: species.speed,
    otherSpeeds: [],
    hitDie: cls.hitDie,
    ...(cls.spellcasting && { spellcasting: cls.spellcasting.ability }),
    slots: lvl1.slots,
    ...(lvl1.prepared !== undefined && { preparedMax: lvl1.prepared }),
    spells: [],
    items: [...toItems(cls.startingEquipment, "c"), ...toItems(bg.equipment, "b")],
    resources: [],
    features: [
      ...featuresAt(packs, cls, 1).map((f) => ({ name: f.name, source: `${cls.name} 1`, text: f.text })),
      ...[...species.traits, ...(species.lineages?.find((l) => l.id === d.lineageId)?.traits ?? [])]
        .filter((t) => (t.level ?? 1) <= 1)
        .map((t) => ({ name: t.name, source: species.name, text: t.text })),
      ...(feat ? [{ name: feat.name, source: "Feat", text: feat.text }] : []),
    ],
    attacks: [],
    gold: cls.startingGold + bg.gold,
    proficiencies: [
      { label: "Armor", items: cls.armor },
      { label: "Weapons", items: cls.weapons },
      { label: "Tools", items: [...cls.tools, ...(bg.tool ? [bg.tool] : [])] },
      { label: "Languages", items: ["Common"] },
    ].filter((p) => p.items.length),
    backstory: "",
  };
  const str = abilityMod(base, "str");
  base.attacks = [{ name: "Unarmed Strike", bonus: str + profBonus(1), damage: String(Math.max(1, 1 + str)), type: "bludgeoning", range: "5 ft" }];
  return base;
}
