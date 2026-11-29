import type { Attack, Character, Item, ItemTemplate, LibraryItem, WeaponStats } from "./types";
import { effectTags, type EffectDef, type Tag } from "./effects";
import { abilityMod, profBonus, sign } from "./rules";


const armor = (name: string, base: number, type: "light" | "medium" | "heavy"): ItemTemplate => ({
  name,
  kind: "armor",
  armor: { base, type },
});

const weapon = (name: string, damage: string, damageType: string, extra: Partial<WeaponStats> = {}): ItemTemplate => ({
  name,
  kind: "weapon",
  weapon: { damage, damageType, ...extra },
});

const ranged = (range: string) => ({ ranged: true, range });

const magic = (key: string, name: string, def: Partial<EffectDef>): EffectDef => ({ key, name, text: "", group: "item", ...def });

// Values from the SRD 5.2 equipment tables.
export const ITEM_CATALOG: ItemTemplate[] = [
  armor("Padded Armor", 11, "light"),
  armor("Leather Armor", 11, "light"),
  armor("Studded Leather", 12, "light"),
  armor("Hide Armor", 12, "medium"),
  armor("Chain Shirt", 13, "medium"),
  armor("Scale Mail", 14, "medium"),
  armor("Breastplate", 14, "medium"),
  armor("Half Plate", 15, "medium"),
  armor("Ring Mail", 14, "heavy"),
  armor("Chain Mail", 16, "heavy"),
  armor("Splint Armor", 17, "heavy"),
  armor("Plate Armor", 18, "heavy"),
  { name: "Shield", kind: "shield" },
  weapon("Club", "1d4", "bludgeoning"),
  weapon("Dagger", "1d4", "piercing", { finesse: true, range: "20/60 ft" }),
  weapon("Greatclub", "1d8", "bludgeoning"),
  weapon("Handaxe", "1d6", "slashing", { range: "20/60 ft" }),
  weapon("Javelin", "1d6", "piercing", { range: "30/120 ft" }),
  weapon("Light Hammer", "1d4", "bludgeoning", { range: "20/60 ft" }),
  weapon("Mace", "1d6", "bludgeoning"),
  weapon("Quarterstaff", "1d6", "bludgeoning", { versatile: "1d8" }),
  weapon("Sickle", "1d4", "slashing"),
  weapon("Spear", "1d6", "piercing", { versatile: "1d8", range: "20/60 ft" }),
  weapon("Dart", "1d4", "piercing", { finesse: true, ...ranged("20/60 ft") }),
  weapon("Light Crossbow", "1d8", "piercing", ranged("80/320 ft")),
  weapon("Shortbow", "1d6", "piercing", ranged("80/320 ft")),
  weapon("Sling", "1d4", "bludgeoning", ranged("30/120 ft")),
  weapon("Battleaxe", "1d8", "slashing", { versatile: "1d10" }),
  weapon("Flail", "1d8", "bludgeoning"),
  weapon("Glaive", "1d10", "slashing", { range: "10 ft" }),
  weapon("Greataxe", "1d12", "slashing"),
  weapon("Greatsword", "2d6", "slashing"),
  weapon("Halberd", "1d10", "slashing", { range: "10 ft" }),
  weapon("Longsword", "1d8", "slashing", { versatile: "1d10" }),
  weapon("Maul", "2d6", "bludgeoning"),
  weapon("Morningstar", "1d8", "piercing"),
  weapon("Pike", "1d10", "piercing", { range: "10 ft" }),
  weapon("Rapier", "1d8", "piercing", { finesse: true }),
  weapon("Scimitar", "1d6", "slashing", { finesse: true }),
  weapon("Shortsword", "1d6", "piercing", { finesse: true }),
  weapon("Trident", "1d8", "piercing", { versatile: "1d10", range: "20/60 ft" }),
  weapon("Warhammer", "1d8", "bludgeoning", { versatile: "1d10" }),
  weapon("War Pick", "1d8", "piercing"),
  weapon("Whip", "1d4", "slashing", { finesse: true, range: "10 ft" }),
  weapon("Hand Crossbow", "1d6", "piercing", ranged("30/120 ft")),
  weapon("Heavy Crossbow", "1d10", "piercing", ranged("100/400 ft")),
  weapon("Longbow", "1d8", "piercing", ranged("150/600 ft")),
  ...[
    "Backpack",
    "Bedroll",
    "Rope",
    "Torch",
    "Rations",
    "Waterskin",
    "Tinderbox",
    "Lantern",
    "Oil",
    "Crowbar",
    "Caltrops",
    "Ball Bearings",
    "Chalk",
    "Ink and Quill",
    "Thieves' Tools",
    "Healer's Kit",
    "Holy Symbol",
    "Component Pouch",
    "Arcane Focus",
    "Druidic Focus",
    "Arrows",
    "Bolts",
    "Quiver",
  ].map((name): ItemTemplate => ({ name, kind: "gear" })),
  { name: "Potion of Healing", kind: "gear", description: "Drink to regain 2d4 + 2 HP." },
  { name: "Potion of Greater Healing", kind: "gear", description: "Drink to regain 4d4 + 4 HP." },
  {
    name: "Cloak of Protection",
    kind: "gear",
    bonus: 1,
    description: "Requires attunement. +1 to Armor Class and saving throws.",
    effect: magic("cloak-of-protection", "Cloak of Protection", { flat: { save: 1 } }),
  },
  {
    name: "Ring of Protection",
    kind: "gear",
    bonus: 1,
    description: "Requires attunement. +1 to Armor Class and saving throws.",
    effect: magic("ring-of-protection", "Ring of Protection", { flat: { save: 1 } }),
  },
  {
    name: "Stone of Good Luck",
    kind: "gear",
    description: "Requires attunement. +1 to ability checks and saving throws.",
    effect: magic("stone-of-good-luck", "Stone of Good Luck", { flat: { check: 1, save: 1 } }),
  },
  {
    name: "Boots of Elvenkind",
    kind: "gear",
    description: "Your steps make no sound. Advantage on Dexterity (Stealth) checks.",
    effect: magic("boots-of-elvenkind", "Boots of Elvenkind", { check: "adv", checkOnly: ["stealth"] }),
  },
  {
    name: "Eyes of the Eagle",
    kind: "gear",
    description: "Requires attunement. Advantage on Wisdom (Perception) checks that rely on sight.",
    effect: magic("eyes-of-the-eagle", "Eyes of the Eagle", { check: "adv", checkOnly: ["perception"] }),
  },
  {
    name: "Gloves of Thievery",
    kind: "gear",
    description: "+5 to Dexterity (Sleight of Hand) checks and checks to pick locks.",
    effect: magic("gloves-of-thievery", "Gloves of Thievery", { flat: { check: 5 }, checkOnly: ["sleightOfHand"] }),
  },
  {
    name: "Sentinel Shield",
    kind: "shield",
    description: "Advantage on initiative and Wisdom (Perception) checks.",
    effect: magic("sentinel-shield", "Sentinel Shield", { initiative: "adv", check: "adv", checkOnly: ["perception"] }),
  },
];

export interface CatalogMatch {
  template: ItemTemplate;
  libraryId?: string;
}

// Each SRD 5.2 weapon's mastery property, usable once a feature grants mastery with that weapon.
const MASTERY_OF: Record<string, string> = {
  club: "Slow", dagger: "Nick", greatclub: "Push", handaxe: "Vex", javelin: "Slow", "light hammer": "Nick", mace: "Sap",
  quarterstaff: "Topple", sickle: "Nick", spear: "Sap", dart: "Vex", "light crossbow": "Slow", shortbow: "Vex", sling: "Slow",
  battleaxe: "Topple", flail: "Sap", glaive: "Graze", greataxe: "Cleave", greatsword: "Graze", halberd: "Cleave", lance: "Topple",
  longsword: "Sap", maul: "Topple", morningstar: "Sap", pike: "Push", rapier: "Vex", scimitar: "Nick", shortsword: "Vex",
  trident: "Topple", warhammer: "Push", "war pick": "Sap", whip: "Slow", blowgun: "Vex", "hand crossbow": "Vex",
  "heavy crossbow": "Push", longbow: "Slow", musket: "Slow", pistol: "Vex",
};

export const MASTERY_TEXT: Record<string, string> = {
  Cleave: "Once per turn, when you hit with a melee attack, attack a second creature within 5 ft of the first. Don't add your ability modifier to that damage.",
  Graze: "When you miss, still deal damage equal to the ability modifier you attacked with.",
  Nick: "Make the extra attack from the Light property as part of the Attack action instead of a bonus action, once per turn.",
  Push: "When you hit, push a Large or smaller creature up to 10 ft straight away from you.",
  Sap: "When you hit, the target has disadvantage on its next attack roll before the start of your next turn.",
  Slow: "When you hit and deal damage, reduce the target's speed by 10 ft until the start of your next turn.",
  Topple: "When you hit, the target makes a Constitution save or falls Prone. Difficulty: 8 + the ability modifier you attacked with + proficiency bonus.",
  Vex: "When you hit and deal damage, you have advantage on your next attack against that creature before the end of your next turn.",
};

// Weapons named in a Weapon Mastery feature, or in feature names like "Slow (Club)".
export function masteredWeapons(c: Character) {
  const out = new Set<string>();
  for (const f of c.features) {
    const named = f.name.match(/^(\w+) \((.+)\)$/);
    if (named && MASTERY_TEXT[named[1]!]) for (const w of named[2]!.split(",")) out.add(w.trim().toLowerCase());
    if (!/mastery/i.test(f.name)) continue;
    const text = f.text.toLowerCase();
    for (const w of Object.keys(MASTERY_OF)) if (new RegExp(`\\b${w}s?\\b`).test(text)) out.add(w);
  }
  return out;
}

export function masteryOf(c: Character, a: Attack, item?: Item) {
  const mastered = masteredWeapons(c);
  const kind = [item ? baseOf(item) : undefined, item?.base, item?.name, a.name.replace(/ \(2H\)$/, "")]
    .filter((x): x is string => !!x)
    .map((x) => x.toLowerCase())
    .find((x) => MASTERY_OF[x] && mastered.has(x));
  if (!kind) return undefined;
  const name = MASTERY_OF[kind]!;
  return { name, text: MASTERY_TEXT[name]! };
}

// Grapple and Shove use the same save difficulty; Martial Arts lets a monk use Dexterity.
export function unarmedDc(c: Character) {
  const monk = c.features.some((f) => /^martial arts$/i.test(f.name));
  const mod = Math.max(abilityMod(c, "str"), monk ? abilityMod(c, "dex") : -99);
  return 8 + profBonus(c.level) + mod;
}

export function searchCatalog(query: string, library: LibraryItem[], packItems: ItemTemplate[] = []): CatalogMatch[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const hit = (t: ItemTemplate) => t.name.toLowerCase().includes(q);
  const campaign = library
    .filter((l) => !l.deleted && hit(l))
    .map(({ id, updatedAt, deleted, ...template }) => ({ template, libraryId: id }));
  const known = [...ITEM_CATALOG, ...packItems].filter(hit).map((template) => ({ template }));
  return [...campaign, ...known].slice(0, 8);
}

// Lowercase letters only, without a leading "cloak of" style wrapper word.
const squash = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(cloak|boots|ring|amulet|staff|wand|rod|hat|belt) of /, "")
    .replace(/[^a-z]/g, "");

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length]!;
}

// Finds the rules item a hand-typed name means, forgiving small typos like "Natures Mantel".
export function matchItem(name: string, templates: ItemTemplate[]): ItemTemplate | undefined {
  const n = squash(name);
  if (n.length < 4) return undefined;
  let best: { t: ItemTemplate; d: number } | undefined;
  for (const t of templates) {
    const d = distance(n, squash(t.name));
    if (d <= Math.min(2, Math.floor(n.length / 6)) && (!best || d < best.d)) best = { t, d };
  }
  return best?.t;
}

const dexCap = { light: Infinity, medium: 2, heavy: 0 };

export function armorClass(c: Character, items: Item[]) {
  const worn = items.filter((i) => i.equipped && i.qty > 0);
  const body = worn.find((i) => i.kind === "armor" && i.armor);
  const parts: string[] = [];
  let total: number;
  if (body?.armor) {
    const dex = Math.min(abilityMod(c, "dex"), dexCap[body.armor.type]);
    total = body.armor.base + (body.bonus ?? 0) + dex;
    parts.push(`${body.name} ${body.armor.base + (body.bonus ?? 0)}`);
    if (dex) parts.push(`Dex ${sign(dex)}`);
  } else {
    total = c.ac;
    parts.push(`Sheet ${c.ac}`);
  }
  // An imported sheet value already counts the shield.
  const sheetOnly = !body && c.acFromSheet;
  for (const i of worn) {
    if (i.kind === "shield" && !sheetOnly) {
      const v = 2 + (i.bonus ?? 0);
      total += v;
      parts.push(`${i.name} +${v}`);
    } else if (i.kind === "gear" && i.bonus) {
      total += i.bonus;
      parts.push(`${i.name} ${sign(i.bonus)}`);
    }
  }
  return { total, parts };
}

export function weaponAttacks(c: Character, items: Item[]): Attack[] {
  const linked = new Set(c.attacks.map((a) => a.itemId));
  const pb = profBonus(c.level);
  const str = abilityMod(c, "str");
  const dex = abilityMod(c, "dex");
  return items.flatMap((i) => {
    const w = i.weapon;
    if (i.kind !== "weapon" || !w || linked.has(i.id)) return [];
    const mod = w.ranged ? dex : w.finesse ? Math.max(str, dex) : str;
    const magic = i.bonus ?? 0;
    const bonus = mod + pb + magic + (w.ranged ? (c.rangedAttackBonus ?? 0) : 0);
    const extra = mod + magic ? sign(mod + magic) : "";
    const base = { itemId: i.id, bonus, type: w.damageType, range: w.range ?? "5 ft" };
    const out: Attack[] = [{ ...base, name: i.name, damage: `${w.damage}${extra}` }];
    if (w.versatile) out.push({ ...base, name: `${i.name} (2H)`, damage: `${w.versatile}${extra}` });
    return out;
  });
}

export function itemTags(i: ItemTemplate): Tag[] {
  const tags: Tag[] = [];
  if (i.kind === "armor" && i.armor) {
    const dex = i.armor.type === "heavy" ? "" : i.armor.type === "medium" ? " + Dex (max 2)" : " + Dex";
    tags.push({ text: `AC ${i.armor.base}${dex}`, tone: "accent" });
    tags.push({ text: `${i.armor.type[0]!.toUpperCase()}${i.armor.type.slice(1)} armor`, tone: "muted" });
  }
  if (i.kind === "shield") tags.push({ text: "+2 AC", tone: "accent" });
  if (i.kind === "weapon" && i.weapon) {
    const w = i.weapon;
    tags.push({ text: `${w.damage} ${w.damageType}`, tone: "accent" });
    if (w.versatile) tags.push({ text: `${w.versatile} two-handed`, tone: "muted" });
    if (w.finesse) tags.push({ text: "Finesse", tone: "muted" });
    if (w.range) tags.push({ text: w.range, tone: "muted" });
  }
  if (i.bonus) {
    tags.push({ text: i.kind === "weapon" ? `+${i.bonus} to hit and damage` : `+${i.bonus} AC`, tone: "accent" });
  }
  if (i.effect) tags.push(...effectTags(i.effect));
  return tags;
}

const sameStats = (a: ItemTemplate, b: ItemTemplate) =>
  a.kind === "weapon"
    ? a.weapon?.damage === b.weapon?.damage && a.weapon?.damageType === b.weapon?.damageType && a.weapon?.versatile === b.weapon?.versatile
    : a.armor?.base === b.armor?.base && a.armor?.type === b.armor?.type;

export const baseItems = (kind: ItemTemplate["kind"]) => ITEM_CATALOG.filter((t) => t.kind === kind);

// The SRD item a named weapon or armor is made from, like Longsword for Sword of Infidelity.
export function baseOf(i: ItemTemplate): string | undefined {
  const name = i.name.toLowerCase();
  if (i.base) return i.base.toLowerCase() === name ? undefined : i.base;
  if (i.kind !== "weapon" && i.kind !== "armor") return undefined;
  const pool = baseItems(i.kind);
  if (pool.some((t) => t.name.toLowerCase() === name)) return undefined;
  const named = pool.filter((t) => name.includes(t.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  if (named) return named.name;
  const same = pool.filter((t) => sameStats(t, i));
  if (same.length === 1) return same[0]!.name;
  const words = name.split(/[^a-z]+/).filter((w) => w.length > 2);
  const hinted = same.filter((t) => words.some((w) => t.name.toLowerCase().includes(w)));
  return hinted.length === 1 ? hinted[0]!.name : undefined;
}

export const itemSummary = (i: ItemTemplate) =>
  itemTags(i)
    .map((t) => t.text)
    .join(", ");

export type Category = "weapons" | "armor" | "magic" | "gear";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "weapons", label: "Weapons" },
  { id: "armor", label: "Armor and shields" },
  { id: "magic", label: "Magic items" },
  { id: "gear", label: "Gear" },
];

export function categoryOf(i: ItemTemplate): Category {
  if (i.kind === "weapon") return "weapons";
  if (i.kind === "armor" || i.kind === "shield") return "armor";
  if (i.bonus || i.effect) return "magic";
  return "gear";
}

const isUnarmed = (a: Attack) => !a.itemId && /^unarmed strike$/i.test(a.name);

// The to-hit and damage bonus an attack gets from current stats alone.
function statBonus(c: Character, items: Item[], a: Attack) {
  const pb = profBonus(c.level);
  const str = abilityMod(c, "str");
  if (isUnarmed(a)) return { hit: str + pb, dmg: str };
  const item = items.find((i) => i.id === a.itemId);
  const w = item?.weapon;
  if (!item || !w) return null;
  const dex = abilityMod(c, "dex");
  const mod = w.ranged ? dex : w.finesse ? Math.max(str, dex) : str;
  const magic = item.bonus ?? 0;
  return { hit: mod + pb + magic + (w.ranged ? (c.rangedAttackBonus ?? 0) : 0), dmg: mod + magic };
}

function splitDamage(damage: string) {
  const m = damage.replace(/\s/g, "").match(/^(\d+d\d+)?([+-]?\d+)?$/);
  if (!m || (!m[1] && !m[2])) return null;
  return { dice: m[1] ?? "", flat: Number(m[2] ?? 0) };
}

// Records what each stored attack adds beyond its stats, so later stat changes flow through.
export function pinAttacks(c: Character): Attack[] {
  return c.attacks.map((a) => {
    if (a.hitAdj !== undefined) return a;
    const base = statBonus(c, c.items, a);
    const dmg = splitDamage(a.damage);
    if (!base || !dmg) return a;
    return { ...a, hitAdj: a.bonus - base.hit, dmgAdj: dmg.flat - base.dmg };
  });
}

export function liveAttack(c: Character, items: Item[], a: Attack): Attack {
  if (a.hitAdj === undefined) return a;
  const base = statBonus(c, items, a);
  const dmg = splitDamage(a.damage);
  if (!base || !dmg) return a;
  const flat = base.dmg + (a.dmgAdj ?? 0);
  const damage = dmg.dice ? `${dmg.dice}${flat ? sign(flat) : ""}` : String(Math.max(1, flat));
  return { ...a, bonus: base.hit + a.hitAdj, damage };
}
