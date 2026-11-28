import type { Attack, Character, Item, ItemTemplate, LibraryItem, WeaponStats } from "./types";
import { summarize, type EffectDef } from "./effects";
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

export function searchCatalog(query: string, library: LibraryItem[]): CatalogMatch[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const hit = (t: ItemTemplate) => t.name.toLowerCase().includes(q);
  const campaign = library.filter(hit).map(({ id, updatedAt, ...template }) => ({ template, libraryId: id }));
  const srd = ITEM_CATALOG.filter(hit).map((template) => ({ template }));
  return [...campaign, ...srd].slice(0, 8);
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
  for (const i of worn) {
    if (i.kind === "shield") {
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

export function itemSummary(i: ItemTemplate) {
  const bonusText = i.bonus ? (i.kind === "gear" ? `+${i.bonus} AC` : `+${i.bonus} magic`) : "";
  const effectText = i.effect ? summarize(i.effect) : "";
  const magic = [bonusText, effectText].filter(Boolean).join(", ");
  const join = (...xs: string[]) => xs.filter(Boolean).join(", ");
  if (i.kind === "armor" && i.armor) {
    const dex = i.armor.type === "heavy" ? "" : i.armor.type === "medium" ? " + Dex (max 2)" : " + Dex";
    return join(`${i.armor.type} armor, AC ${i.armor.base}${dex}`, magic);
  }
  if (i.kind === "shield") return join("Shield, +2 AC", magic);
  if (i.kind === "weapon" && i.weapon) {
    const w = i.weapon;
    return join(
      `${w.damage} ${w.damageType}`,
      w.versatile ? `${w.versatile} two-handed` : "",
      w.finesse ? "finesse" : "",
      w.range ?? "",
      magic,
    );
  }
  return magic;
}
