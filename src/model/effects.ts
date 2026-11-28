import type { Ability, Item, Skill } from "./types";
import { ABILITIES, SKILLS } from "./rules";

export type Mode = "adv" | "dis";
export type RollKind = "attack" | "check" | "save" | "initiative";
type Base = "attack" | "check" | "save";

export interface EffectDef {
  key: string;
  name: string;
  text: string;
  group: "condition" | "effect" | "custom" | "item";
  attack?: Mode;
  check?: Mode;
  save?: Mode;
  saveOnly?: Ability[];
  checkOnly?: Skill[];
  initiative?: Mode;
  autoFail?: Ability[];
  dice?: Partial<Record<Base, string>>;
  flat?: Partial<Record<Base, number>>;
  speedZero?: boolean;
}

export interface ActiveEffect {
  id: string;
  def: EffectDef;
}

const STR_DEX: Ability[] = ["str", "dex"];

// Rules follow the 2024 SRD 5.2 condition text.
export const CATALOG: EffectDef[] = [
  {
    key: "blinded",
    name: "Blinded",
    group: "condition",
    attack: "dis",
    text: "You can't see. Your attacks have disadvantage; attacks against you have advantage. You fail checks that need sight.",
  },
  {
    key: "charmed",
    name: "Charmed",
    group: "condition",
    text: "You can't attack the charmer, and it has advantage on social checks against you.",
  },
  {
    key: "deafened",
    name: "Deafened",
    group: "condition",
    text: "You can't hear, and you fail checks that need hearing.",
  },
  {
    key: "frightened",
    name: "Frightened",
    group: "condition",
    attack: "dis",
    check: "dis",
    text: "Disadvantage on attacks and ability checks while the source is in sight. You can't move closer to it.",
  },
  {
    key: "grappled",
    name: "Grappled",
    group: "condition",
    attack: "dis",
    speedZero: true,
    text: "Speed 0. Disadvantage on attacks against anyone except the grappler.",
  },
  {
    key: "incapacitated",
    name: "Incapacitated",
    group: "condition",
    initiative: "dis",
    text: "You can't take actions, bonus actions or reactions, and your concentration breaks.",
  },
  {
    key: "invisible",
    name: "Invisible",
    group: "condition",
    attack: "adv",
    initiative: "adv",
    text: "Advantage on initiative and attacks. Attacks against you have disadvantage.",
  },
  {
    key: "paralyzed",
    name: "Paralyzed",
    group: "condition",
    autoFail: STR_DEX,
    initiative: "dis",
    speedZero: true,
    text: "Incapacitated, speed 0. You fail Strength and Dexterity saves. Attacks against you have advantage, and hits within 5 ft are critical.",
  },
  {
    key: "petrified",
    name: "Petrified",
    group: "condition",
    autoFail: STR_DEX,
    initiative: "dis",
    speedZero: true,
    text: "Turned to stone. Incapacitated, speed 0, resistant to all damage. You fail Strength and Dexterity saves.",
  },
  {
    key: "poisoned",
    name: "Poisoned",
    group: "condition",
    attack: "dis",
    check: "dis",
    text: "Disadvantage on attack rolls and ability checks.",
  },
  {
    key: "prone",
    name: "Prone",
    group: "condition",
    attack: "dis",
    text: "Disadvantage on attacks. Attacks within 5 ft have advantage against you; farther ones have disadvantage.",
  },
  {
    key: "restrained",
    name: "Restrained",
    group: "condition",
    attack: "dis",
    save: "dis",
    saveOnly: ["dex"],
    speedZero: true,
    text: "Speed 0. Disadvantage on attacks and Dexterity saves. Attacks against you have advantage.",
  },
  {
    key: "stunned",
    name: "Stunned",
    group: "condition",
    autoFail: STR_DEX,
    initiative: "dis",
    text: "Incapacitated. You fail Strength and Dexterity saves. Attacks against you have advantage.",
  },
  {
    key: "unconscious",
    name: "Unconscious",
    group: "condition",
    autoFail: STR_DEX,
    initiative: "dis",
    speedZero: true,
    text: "Incapacitated and prone, speed 0. You fail Strength and Dexterity saves. Hits within 5 ft are critical.",
  },
  {
    key: "bless",
    name: "Blessed",
    group: "effect",
    dice: { attack: "1d4", save: "1d4" },
    text: "From Bless: add 1d4 to attack rolls and saving throws.",
  },
  {
    key: "bane",
    name: "Baned",
    group: "effect",
    dice: { attack: "-1d4", save: "-1d4" },
    text: "From Bane: subtract 1d4 from attack rolls and saving throws.",
  },
  {
    key: "guidance",
    name: "Guided",
    group: "effect",
    dice: { check: "1d4" },
    text: "From Guidance: add 1d4 to ability checks.",
  },
  {
    key: "dodging",
    name: "Dodging",
    group: "effect",
    save: "adv",
    saveOnly: ["dex"],
    text: "Attacks against you have disadvantage, and you have advantage on Dexterity saves.",
  },
  {
    key: "confused",
    name: "Confused",
    group: "effect",
    text: "From Confusion: no reactions. At the start of each turn, roll a d10 to see what you do.",
  },
];

export interface D20Mods {
  adv: string[];
  dis: string[];
  dice: { expr: string; source: string }[];
  flat: number;
  flatParts: { n: number; source: string }[];
  autoFail: string[];
}

export function d20Mods(
  effects: ActiveEffect[],
  exhaustion: number,
  kind: RollKind,
  ability?: Ability,
  skill?: Skill,
): D20Mods {
  const m: D20Mods = { adv: [], dis: [], dice: [], flat: 0, flatParts: [], autoFail: [] };
  const addFlat = (n: number, source: string) => {
    m.flat += n;
    m.flatParts.push({ n, source });
  };
  if (exhaustion) addFlat(-2 * exhaustion, "Exhaustion");
  const base: Base = kind === "initiative" ? "check" : kind;
  for (const { def } of effects) {
    const apply = (mode?: Mode) => {
      if (mode === "adv") m.adv.push(def.name);
      if (mode === "dis") m.dis.push(def.name);
    };
    if (base === "save" && ability && def.autoFail?.includes(ability)) m.autoFail.push(def.name);
    const limited =
      (base === "save" && def.saveOnly && !(ability && def.saveOnly.includes(ability))) ||
      (base === "check" && def.checkOnly && !(skill && def.checkOnly.includes(skill)));
    if (!limited) {
      apply(def[base]);
      const extra = def.dice?.[base];
      if (extra) m.dice.push({ expr: extra, source: def.name });
      const flat = def.flat?.[base];
      if (flat) addFlat(flat, def.name);
    }
    if (kind === "initiative") apply(def.initiative);
  }
  return m;
}

export const modeOf = (m: D20Mods): Mode | undefined =>
  m.adv.length && !m.dis.length ? "adv" : m.dis.length && !m.adv.length ? "dis" : undefined;

export function speedOf(base: number, effects: ActiveEffect[], exhaustion: number) {
  if (effects.some((e) => e.def.speedZero)) return 0;
  return Math.max(0, base - 5 * exhaustion);
}

export interface Tag {
  text: string;
  tone: "accent" | "ok" | "danger" | "muted";
}

const modeWord = { adv: "Advantage", dis: "Disadvantage" };
const modeTone = { adv: "ok", dis: "danger" } as const;
const names = (xs: string[]) => xs.join(" and ");
const abilityNames = (xs: Ability[]) => names(xs.map((a) => ABILITIES.find((x) => x.id === a)?.name ?? a));
const skillNames = (xs: Skill[]) => names(xs.map((s) => SKILLS.find((x) => x.id === s)?.name ?? s));

export function effectTags(def: EffectDef): Tag[] {
  const tags: Tag[] = [];
  const checks = def.checkOnly ? skillNames(def.checkOnly) : "ability checks";
  const saves = def.saveOnly ? `${abilityNames(def.saveOnly)} saves` : "saves";
  const what = { attack: "attacks", check: checks, save: saves };
  if (def.attack) tags.push({ text: `${modeWord[def.attack]} on attacks`, tone: modeTone[def.attack] });
  if (def.check) tags.push({ text: `${modeWord[def.check]} on ${checks}`, tone: modeTone[def.check] });
  if (def.save) tags.push({ text: `${modeWord[def.save]} on ${saves}`, tone: modeTone[def.save] });
  if (def.autoFail) tags.push({ text: `Fails ${abilityNames(def.autoFail)} saves`, tone: "danger" });
  if (def.initiative && def.initiative !== def.check)
    tags.push({ text: `${modeWord[def.initiative]} on initiative`, tone: modeTone[def.initiative] });
  for (const [k, v] of Object.entries(def.dice ?? {})) {
    const neg = v.startsWith("-");
    tags.push({ text: `${neg ? v : `+${v}`} to ${what[k as Base]}`, tone: neg ? "danger" : "accent" });
  }
  for (const [k, v] of Object.entries(def.flat ?? {})) {
    if (v) tags.push({ text: `${v > 0 ? "+" : ""}${v} to ${what[k as Base]}`, tone: v > 0 ? "accent" : "danger" });
  }
  if (def.speedZero) tags.push({ text: "Speed 0", tone: "danger" });
  return tags;
}

export function summarize(def: EffectDef): string {
  return effectTags(def).map((t) => t.text).join(", ") || "No roll changes";
}

export function itemEffects(items: Item[]): ActiveEffect[] {
  return items
    .filter((i) => i.equipped && i.qty > 0 && i.effect)
    .map((i) => ({ id: `item-${i.id}`, def: { ...i.effect!, name: i.name, group: "item" as const } }));
}
