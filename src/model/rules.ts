import type { Ability, Character, Feature, Skill, Spell } from "./types";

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

// Extra Attack lets one Attack action hold several attacks; fighters get more at levels 11 and 20.
export function attacksPerAction(c: Character): { count: number; feature?: Feature } {
  const tiers: [number, RegExp][] = [
    [4, /three extra attacks|extra attack \(3\)/],
    [3, /two extra attacks|extra attack \(2\)/],
    [2, /^extra attack\b|thirsting blade/],
  ];
  for (const [count, re] of tiers) {
    const feature = c.features.find((f) => re.test(f.name.toLowerCase()));
    if (feature) return { count, feature };
  }
  return { count: 1 };
}

// Paladin Aura of Protection adds the Charisma modifier, at least +1, to every save.
export const auraBonus = (c: Character) =>
  c.features.some((f) => /^aura of protection$/i.test(f.name)) ? Math.max(1, abilityMod(c, "cha")) : 0;

export const saveBonus = (c: Character, a: Ability) =>
  abilityMod(c, a) + (c.saveProfs.includes(a) ? profBonus(c.level) : 0) + auraBonus(c);

export type SkillRank = "none" | "prof" | "expert";

export const skillRank = (c: Character, s: Skill): SkillRank =>
  c.skillExpertise.includes(s) ? "expert" : c.skillProfs.includes(s) ? "prof" : "none";

const hasFeature = (c: Character, name: string) => c.features.some((f) => f.name.toLowerCase() === name);

// Jack of All Trades adds half proficiency to skills you lack; the Thaumaturge Divine Order adds Wisdom to Arcana and Religion.
export function skillBonus(c: Character, s: (typeof SKILLS)[number]) {
  const rank = skillRank(c, s.id);
  const pb = profBonus(c.level);
  let bonus = abilityMod(c, s.ability) + (rank === "expert" ? pb * 2 : rank === "prof" ? pb : 0);
  if (rank === "none" && hasFeature(c, "jack of all trades")) bonus += Math.floor(pb / 2);
  if ((s.id === "arcana" || s.id === "religion") && hasFeature(c, "thaumaturge")) bonus += Math.max(1, abilityMod(c, "wis"));
  return bonus;
}

export const initiative = (c: Character) => abilityMod(c, "dex") + c.initBonus;

// The dice a damage spell rolls: cantrips gain a die at levels 5, 11 and 17, and slots above the spell's level add their listed dice.
export function spellDamage(c: Character, sp: Spell, slot: number | null) {
  const m = sp.damage?.trim().match(/^(\d+)d(\d+)\s*([+-]\s*\d+)?\s*([a-z]+)?/i);
  if (!m) return null;
  let count = Number(m[1]);
  const sides = Number(m[2]);
  // Several-beam cantrips like Eldritch Blast add beams, not dice.
  if (sp.level === 0 && count === 1 && !/\bbeams\b/i.test(`${sp.description} ${sp.higherLevel ?? ""}`)) {
    count *= 1 + Number(c.level >= 5) + Number(c.level >= 11) + Number(c.level >= 17);
  }
  const up = sp.higherLevel?.match(/increases by (\d+)d(\d+) for each (?:spell )?slot level above (\d+)/i);
  if (up && slot && Number(up[2]) === sides && slot > Number(up[3])) count += Number(up[1]) * (slot - Number(up[3]));
  const flat = m[3]?.replace(/\s/g, "") ?? "";
  return { expr: `${count}d${sides}${flat}`, type: (m[4] ?? "").toLowerCase() };
}

export function passive(c: Character, id: Skill) {
  const s = SKILLS.find((x) => x.id === id)!;
  return 10 + skillBonus(c, s);
}

export const spellDc = (c: Character) =>
  c.spellcasting ? 8 + profBonus(c.level) + abilityMod(c, c.spellcasting) : null;

export const spellAttack = (c: Character) =>
  c.spellcasting ? profBonus(c.level) + abilityMod(c, c.spellcasting) : null;

export interface Rolled {
  sides: number;
  value: number;
  neg?: boolean;
}

export interface Roll {
  expr: string;
  dice: Rolled[];
  total: number;
  dropped?: number;
  mode?: "adv" | "dis";
}

export const mainDie = (expr: string) => Number(expr.match(/d(\d+)/)?.[1] ?? 20);

export const hasDice = (expr: string) => /d\d/.test(expr);

const die = (sides: number) => 1 + Math.floor(Math.random() * sides);

export function roll(expr: string): Roll {
  const dice: Rolled[] = [];
  let total = 0;
  for (const term of expr.replace(/\s+/g, "").match(/[+-]?[^+-]+/g) ?? []) {
    const neg = term.startsWith("-");
    const body = term.replace(/^[+-]/, "");
    const m = body.match(/^(\d*)d(\d+)$/);
    let value = 0;
    if (m) {
      for (let i = 0; i < Number(m[1] || 1); i++) {
        const sides = Number(m[2]);
        const r = die(sides);
        dice.push(neg ? { sides, value: r, neg } : { sides, value: r });
        value += r;
      }
    } else {
      value = Number(body) || 0;
    }
    total += neg ? -value : value;
  }
  return { expr, dice, total };
}

export function rollD20(bonus: number, mode: "adv" | "dis" | undefined, extra: string[]): Roll {
  const first = die(20);
  const dice: Rolled[] = [{ sides: 20, value: first }];
  let kept = first;
  let dropped: number | undefined;
  if (mode) {
    const second = die(20);
    dice.push({ sides: 20, value: second });
    const useSecond = mode === "adv" ? second > first : second < first;
    kept = useSecond ? second : first;
    dropped = useSecond ? 0 : 1;
  }
  let total = kept + bonus;
  for (const e of extra) {
    const r = roll(e);
    dice.push(...r.dice);
    total += r.total;
  }
  return { expr: `1d20${sign(bonus)}`, dice, total, dropped, mode };
}
