import type { Ability, Character, Skill } from "./types";

export const ABILITIES: { id: Ability; name: string }[] = [
  { id: "str", name: "Strength" },
  { id: "dex", name: "Dexterity" },
  { id: "con", name: "Constitution" },
  { id: "int", name: "Intelligence" },
  { id: "wis", name: "Wisdom" },
  { id: "cha", name: "Charisma" },
];

export const SKILLS: { id: Skill; name: string; ability: Ability }[] = [
  { id: "acrobatics", name: "Acrobatics", ability: "dex" },
  { id: "animalHandling", name: "Animal Handling", ability: "wis" },
  { id: "arcana", name: "Arcana", ability: "int" },
  { id: "athletics", name: "Athletics", ability: "str" },
  { id: "deception", name: "Deception", ability: "cha" },
  { id: "history", name: "History", ability: "int" },
  { id: "insight", name: "Insight", ability: "wis" },
  { id: "intimidation", name: "Intimidation", ability: "cha" },
  { id: "investigation", name: "Investigation", ability: "int" },
  { id: "medicine", name: "Medicine", ability: "wis" },
  { id: "nature", name: "Nature", ability: "int" },
  { id: "perception", name: "Perception", ability: "wis" },
  { id: "performance", name: "Performance", ability: "cha" },
  { id: "persuasion", name: "Persuasion", ability: "cha" },
  { id: "religion", name: "Religion", ability: "int" },
  { id: "sleightOfHand", name: "Sleight of Hand", ability: "dex" },
  { id: "stealth", name: "Stealth", ability: "dex" },
  { id: "survival", name: "Survival", ability: "wis" },
];

export const abilityName = (a: Ability) => ABILITIES.find((x) => x.id === a)!.name;

export const mod = (score: number) => Math.floor((score - 10) / 2);
export const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
export const profBonus = (level: number) => 2 + Math.floor((level - 1) / 4);

export const abilityMod = (c: Character, a: Ability) => mod(c.abilities[a]);

export const saveBonus = (c: Character, a: Ability) =>
  abilityMod(c, a) + (c.saveProfs.includes(a) ? profBonus(c.level) : 0);

export type SkillRank = "none" | "prof" | "expert";

export const skillRank = (c: Character, s: Skill): SkillRank =>
  c.skillExpertise.includes(s) ? "expert" : c.skillProfs.includes(s) ? "prof" : "none";

export function skillBonus(c: Character, s: (typeof SKILLS)[number]) {
  const rank = skillRank(c, s.id);
  const pb = profBonus(c.level);
  return abilityMod(c, s.ability) + (rank === "expert" ? pb * 2 : rank === "prof" ? pb : 0);
}

export const initiative = (c: Character) => abilityMod(c, "dex") + c.initBonus;

export function passive(c: Character, id: Skill) {
  const s = SKILLS.find((x) => x.id === id)!;
  return 10 + skillBonus(c, s);
}

export const spellDc = (c: Character) =>
  c.spellcasting ? 8 + profBonus(c.level) + abilityMod(c, c.spellcasting) : null;

export const spellAttack = (c: Character) =>
  c.spellcasting ? profBonus(c.level) + abilityMod(c, c.spellcasting) : null;

export interface Roll {
  expr: string;
  rolls: number[];
  total: number;
}

const die = (sides: number) => 1 + Math.floor(Math.random() * sides);

export function roll(expr: string): Roll {
  const rolls: number[] = [];
  let total = 0;
  for (const term of expr.replace(/\s+/g, "").match(/[+-]?[^+-]+/g) ?? []) {
    const neg = term.startsWith("-");
    const body = term.replace(/^[+-]/, "");
    const m = body.match(/^(\d*)d(\d+)$/);
    let value = 0;
    if (m) {
      for (let i = 0; i < Number(m[1] || 1); i++) {
        const r = die(Number(m[2]));
        rolls.push(r);
        value += r;
      }
    } else {
      value = Number(body) || 0;
    }
    total += neg ? -value : value;
  }
  return { expr, rolls, total };
}

export const d20 = (bonus: number) => roll(`1d20${sign(bonus)}`);
