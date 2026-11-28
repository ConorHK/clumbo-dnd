// Builds public/packs/srd-5.2.json from the 5e-bits 2024 SRD export.
// Usage: bun scripts/build-srd52.ts <directory holding the 5e-SRD-*.json files>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Ability, Skill, Spell } from "../src/model/types";
import type {
  BackgroundData,
  ClassData,
  ClassLevel,
  ContentPack,
  FeatData,
  FeatureData,
  PackItem,
  SpeciesData,
  SpeciesTrait,
  SubclassData,
} from "../src/model/content";

interface Ref {
  index: string;
  name: string;
  url: string;
  note?: string | null;
}

interface Option {
  option_type: string;
  item?: Ref;
  of?: Ref;
  count?: number;
  unit?: string;
  items?: Option[];
  choice?: Choice;
}

interface Choice {
  desc?: string;
  choose: number;
  from: { options?: Option[]; equipment_category?: Ref };
}

interface SrdClass {
  index: string;
  name: string;
  hit_die: number;
  proficiency_choices: Choice[];
  proficiencies: Ref[];
  saving_throws: Ref[];
  spellcasting?: { spellcasting_ability: Ref };
  starting_equipment_options: Choice[];
}

interface SrdLevel {
  level: number;
  prof_bonus?: number;
  features: Ref[];
  spellcasting?: Record<string, number>;
  class: Ref;
  subclass?: Ref;
}

interface SrdFeature {
  index: string;
  name: string;
  class: Ref;
  subclass?: Ref | null;
  level: Ref;
  description: string;
}

interface SrdSubclass {
  index: string;
  name: string;
  class: Ref;
  summary?: string;
  description: string;
}

interface SrdSpecies {
  index: string;
  name: string;
  size: string | null;
  size_options?: { from: { options: { size: string }[] } } | null;
  speed: number;
  traits: Ref[];
  subspecies?: Ref[];
}

interface SrdSubspecies {
  index: string;
  name: string;
  traits: (Ref & { level: number })[];
}

interface SrdTrait {
  index: string;
  name: string;
  description: string;
}

interface SrdBackground {
  index: string;
  name: string;
  ability_scores: Ref[];
  feat?: Ref;
  proficiencies: Ref[];
  proficiency_choices?: Choice[] | null;
  equipment_options: Choice[];
}

interface SrdFeat {
  index: string;
  name: string;
  type: string;
  description: string;
  prerequisites?: { minimum_level?: number; feature_named?: string } | null;
  prerequisite_options?: { desc: string } | null;
}

interface SrdEquipment {
  index: string;
  name: string;
  equipment_categories: Ref[];
  weight?: number;
  description?: string;
  armor_class?: { base: number };
  damage?: { damage_dice: string; damage_type: Ref };
  two_handed_damage?: { damage_dice: string };
  range?: { normal: number; long?: number };
  throw_range?: { normal: number; long: number };
  properties?: Ref[];
}

interface SrdSpell {
  index: string;
  name: string;
  description: string;
  higher_level?: string;
  range: string;
  components: string[];
  ritual: boolean;
  duration: string;
  concentration: boolean;
  casting_time: string;
  level: number;
  attack_type?: string | null;
  damage?: { damage_type?: Ref; damage_at_slot_level?: Record<string, string> } | null;
  school: Ref;
  classes: Ref[];
}

const dir = process.argv[2];
if (!dir) throw new Error("pass the directory holding the 5e-SRD-*.json files");
const load = <T>(name: string): T[] => JSON.parse(readFileSync(join(dir, `5e-SRD-${name}.json`), "utf8"));

const srdClasses = load<SrdClass>("Classes");
const srdLevels = load<SrdLevel>("Levels");
const srdFeatures = load<SrdFeature>("Features");
const srdSubclasses = load<SrdSubclass>("Subclasses");
const srdSpecies = load<SrdSpecies>("Species");
const srdSubspecies = load<SrdSubspecies>("Subspecies");
const srdTraits = load<SrdTrait>("Traits");
const srdBackgrounds = load<SrdBackground>("Backgrounds");
const srdFeats = load<SrdFeat>("Feats");
const srdSpells = load<SrdSpell>("Spells");
const equipment = new Map(load<SrdEquipment>("Equipment").map((e) => [e.index, e]));
const traits = new Map(srdTraits.map((t) => [t.index, t]));
const srdProficiencyType = new Map(load<{ index: string; type: string }>("Proficiencies").map((p) => [p.index, p.type]));
const TOOL_TYPES = new Set(["Artisan's Tools", "Musical Instruments", "Other", "Tools"]);

// The export comes from PDF text, so it keeps line-break hyphens ("Blud- geoning") and indented paragraphs.
function clean(text: string) {
  return text
    .replace(/â€™|[‘’]/g, "'")
    .replace(/(\w)- (?!(?:the|a|an|and|or|to|of)\b)([a-z])/g, "$1$2")
    .replace(/\n +/g, "\n\n")
    .trim();
}

const shortRange = (r: string) => r.replace(/ feet/g, " ft").replace(/ foot/g, " ft");
const ability = (r: Ref) => r.index as Ability;
const skillId = (index: string) =>
  index.replace(/^skill-/, "").replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) as Skill;
const plain = (name: string) => name.replace(/^(Tool|Skill): /, "");

function itemOf(ref: Ref, count = 1): PackItem {
  const e = equipment.get(ref.index);
  const item: PackItem = e ? template(e) : { name: ref.name.replace(/s$/, ""), kind: "gear" };
  if (count > 1) item.qty = count;
  if (ref.note) item.notes = ref.note;
  return item;
}

function template(e: SrdEquipment): PackItem {
  const cats = new Set(e.equipment_categories.map((c) => c.index));
  const props = new Set(e.properties?.map((p) => p.index));
  const item: PackItem = { name: e.name, kind: "gear" };
  if (e.weight) item.weight = e.weight;
  const focus = e.equipment_categories.find((c) => c.index.endsWith("-foci"));
  if (focus) item.notes = focus.name.replace(/Foci$/, "Focus");
  if (cats.has("shields")) item.kind = "shield";
  else if (e.armor_class) {
    const type = cats.has("heavy-armor") ? "heavy" : cats.has("medium-armor") ? "medium" : "light";
    item.kind = "armor";
    item.armor = { base: e.armor_class.base, type };
  } else if (e.damage) {
    item.kind = "weapon";
    item.weapon = { damage: e.damage.damage_dice, damageType: e.damage.damage_type.name.toLowerCase() };
    if (props.has("finesse")) item.weapon.finesse = true;
    if (e.two_handed_damage && props.has("versatile")) item.weapon.versatile = e.two_handed_damage.damage_dice;
    if (cats.has("ranged-weapons") && e.range) {
      item.weapon.ranged = true;
      item.weapon.range = `${e.range.normal}/${e.range.long} ft`;
    } else if (e.throw_range) item.weapon.range = `${e.throw_range.normal}/${e.throw_range.long} ft`;
    else if (props.has("reach")) item.weapon.range = "10 ft";
  } else if (e.description) item.description = clean(e.description);
  return item;
}

const GOLD_PER: Record<string, number> = { gp: 1, sp: 0.1, cp: 0.01 };

// Each set offers a gear bundle or gold only; take the first bundle.
function bundle(choices: Choice[]) {
  const items: PackItem[] = [];
  let gold = 0;
  const first = choices[0]?.from.options?.find((o) => o.option_type === "multiple");
  for (const o of first?.items ?? []) {
    if (o.option_type === "money") gold += (o.count ?? 0) * (GOLD_PER[o.unit ?? "gp"] ?? 1);
    else if (o.of) items.push(itemOf(o.of, o.count));
    else if (o.choice) {
      const cat = o.choice.from.equipment_category?.name.replace(/s$/, "");
      items.push({ name: clean(o.choice.desc ?? cat ?? "Item of your choice"), kind: "gear", notes: "Your choice" });
    }
  }
  return { items, gold };
}

const levelOf = new Map<string, number>();
for (const l of srdLevels) for (const f of l.features) levelOf.set(f.index, l.level);

const features: FeatureData[] = srdFeatures.map((f) => {
  const level = levelOf.get(f.index) ?? Number(f.level.index.split("-").pop());
  const feature: FeatureData = { id: f.index, name: f.name, className: f.class.name, level, text: clean(f.description) };
  if (f.subclass) feature.subclass = f.subclass.name;
  return feature;
});

const slotsOf = (sc: Record<string, number>) => {
  const slots = Array.from({ length: 9 }, (_, i) => sc[`spell_slots_level_${i + 1}`] ?? 0);
  while (slots.length && slots[slots.length - 1] === 0) slots.pop();
  return slots;
};

const classes: ClassData[] = srdClasses.map((c) => {
  const own = srdLevels.filter((l) => l.class.index === c.index);
  const levels: ClassLevel[] = own
    .filter((l) => !l.subclass)
    .sort((a, b) => a.level - b.level)
    .map((l) => {
      const level: ClassLevel = {
        level: l.level,
        profBonus: l.prof_bonus ?? 0,
        features: l.features.map((f) => f.index),
        slots: l.spellcasting ? slotsOf(l.spellcasting) : [],
      };
      if (l.spellcasting?.cantrips_known) level.cantrips = l.spellcasting.cantrips_known;
      if (l.spellcasting?.prepared_spells) level.prepared = l.spellcasting.prepared_spells;
      return level;
    });
  const profs = new Map(c.proficiencies.map((p) => [p.index, p]));
  const typeOf = (p: Ref) => srdProficiencyType.get(p.index) ?? "";
  const armor = [...profs.values()]
    .filter((p) => typeOf(p) === "Armor")
    .flatMap((p) => (p.index === "all-armor" ? ["Light Armor", "Medium Armor", "Heavy Armor"] : [p.name]));
  const weapons = [...profs.values()].filter((p) => typeOf(p) === "Weapons").map((p) => p.name);
  const toolProfs = [...profs.values()].filter((p) => TOOL_TYPES.has(typeOf(p))).map((p) => plain(p.name));
  const [skillChoice, ...toolChoices] = c.proficiency_choices;
  const tools = [...toolProfs, ...toolChoices.map((ch) => clean(ch.desc ?? ""))];
  const { items, gold } = bundle(c.starting_equipment_options);
  const subLevels = own.filter((l) => l.subclass).map((l) => l.level);
  const data: ClassData = {
    id: c.index,
    name: c.name,
    hitDie: c.hit_die,
    saves: c.saving_throws.map(ability),
    skillChoices: {
      count: skillChoice?.choose ?? 0,
      from: skillChoice?.from.options?.flatMap((o) => (o.item ? [skillId(o.item.index)] : [])) ?? [],
    },
    armor,
    weapons,
    tools,
    subclassLevel: subLevels.length ? Math.min(...subLevels) : 3,
    levels,
    startingEquipment: items,
    startingGold: gold,
  };
  if (c.spellcasting) data.spellcasting = { ability: ability(c.spellcasting.spellcasting_ability) };
  return data;
});

const subclasses: SubclassData[] = srdSubclasses.map((s) => ({
  id: s.index,
  name: s.name,
  className: s.class.name,
  text: clean(s.summary ? `${s.summary}.\n\n${s.description}` : s.description),
}));

const traitOf = (ref: Ref & { level?: number }): SpeciesTrait => {
  const t = traits.get(ref.index);
  const trait: SpeciesTrait = { name: t?.name ?? ref.name, text: clean(t?.description ?? "") };
  if (ref.level && ref.level > 1) trait.level = ref.level;
  return trait;
};

const subspecies = new Map(srdSubspecies.map((s) => [s.index, s]));
const species: SpeciesData[] = srdSpecies.map((s) => {
  const data: SpeciesData = {
    id: s.index,
    name: s.name,
    size: s.size ?? s.size_options?.from.options.map((o) => o.size).join(" or ") ?? "Medium",
    speed: s.speed,
    traits: s.traits.map(traitOf),
  };
  const lineages = (s.subspecies ?? []).flatMap((r) => {
    const sub = subspecies.get(r.index);
    return sub ? [{ id: sub.index, name: sub.name, traits: sub.traits.map(traitOf) }] : [];
  });
  if (lineages.length) data.lineages = lineages;
  return data;
});

const orList = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : (names[0] ?? "");

const backgrounds: BackgroundData[] = srdBackgrounds.map((b) => {
  const { items, gold } = bundle(b.equipment_options);
  const tool = b.proficiencies.find((p) => p.index.startsWith("tool-"));
  const toolChoice = b.proficiency_choices?.[0]?.from.options?.flatMap((o) => (o.item ? [plain(o.item.name)] : []));
  const data: BackgroundData = {
    id: b.index,
    name: b.name,
    abilities: b.ability_scores.map(ability),
    skills: b.proficiencies.filter((p) => p.index.startsWith("skill-")).map((p) => skillId(p.index)),
    equipment: items,
    gold,
  };
  if (tool) data.tool = plain(tool.name);
  else if (toolChoice?.length) data.tool = orList(toolChoice);
  if (b.feat) data.feat = b.feat.note ? `${b.feat.name} (${b.feat.note})` : b.feat.name;
  return data;
});

const titleCase = (s: string) => s.replace(/(^|-)(\w)/g, (_, sep: string, c: string) => (sep ? " " : "") + c.toUpperCase());

function prerequisite(f: SrdFeat) {
  const parts: string[] = [];
  if (f.prerequisites?.minimum_level) parts.push(`Level ${f.prerequisites.minimum_level}+`);
  if (f.prerequisites?.feature_named) parts.push(`${f.prerequisites.feature_named} Feature`);
  if (f.prerequisite_options?.desc) parts.push(f.prerequisite_options.desc);
  return parts.length ? `Prerequisite: ${parts.join("; ")}\n\n` : "";
}

const feats: FeatData[] = srdFeats.map((f) => ({
  id: f.index,
  name: f.name,
  category: titleCase(f.type),
  text: prerequisite(f) + clean(f.description),
}));

const SAVE_RE = /\b(?:makes?|fails?|succeeds? on) an? (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/;

function damageOf(s: SrdSpell) {
  const d = s.damage;
  const dice = d?.damage_at_slot_level?.[String(s.level)] ?? Object.values(d?.damage_at_slot_level ?? {})[0];
  if (!dice) return undefined;
  return d?.damage_type ? `${dice} ${d.damage_type.name.toLowerCase()}` : dice;
}

const spells: Spell[] = srdSpells.map((s) => {
  const description = clean(s.description);
  const spell: Spell = {
    id: s.index,
    name: s.name,
    level: s.level,
    school: s.school.name,
    castingTime: s.casting_time,
    range: shortRange(s.range),
    components: s.components.join(", "),
    duration: s.duration,
    description,
    classes: s.classes.map((c) => c.name),
  };
  if (s.concentration) spell.concentration = true;
  if (s.ritual) spell.ritual = true;
  if (s.attack_type) spell.attack = true;
  // The 2024 export has no save field, so read the ability from the text.
  const save = description.match(SAVE_RE)?.[1];
  if (save) spell.save = save.slice(0, 3).toLowerCase() as Ability;
  const damage = damageOf(s);
  if (damage) spell.damage = damage;
  if (s.higher_level) spell.higherLevel = clean(s.higher_level);
  return spell;
});

const pack: ContentPack = {
  id: "srd-5.2",
  name: "System Reference Document 5.2",
  attribution:
    "This work includes material from the System Reference Document 5.2 by Wizards of the Coast LLC, licensed under CC BY 4.0. Data converted from the 5e-bits database (MIT).",
  spells,
  classes,
  features,
  subclasses,
  species,
  backgrounds,
  feats,
};

mkdirSync("public/packs", { recursive: true });
writeFileSync("public/packs/srd-5.2.json", JSON.stringify(pack));
console.log(
  `wrote ${classes.length} classes, ${features.length} features, ${subclasses.length} subclasses, ` +
    `${species.length} species, ${backgrounds.length} backgrounds, ${feats.length} feats, ${spells.length} spells`,
);
