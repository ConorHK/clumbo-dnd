import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { Ability, Attack, Character, Feature, Item, Resource, Skill, Spell } from "../model/types";
import type { ContentPack } from "../model/content";
import { ITEM_CATALOG, armorClass, pinAttacks } from "../model/items";
import { ABILITIES, SKILLS, mod, profBonus } from "../model/rules";

export interface ImportResult {
  character: Character;
  warnings: string[];
}

// One filled form field, in the order D&D Beyond wrote it.
export interface Field {
  name: string;
  value: string;
  page: number;
}

const ascii = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-");

// Field names carry stray and doubled spaces ("DEXmod ", "CLASS  LEVEL"), so keys drop all whitespace.
const key = (name: string) => name.replace(/\s+/g, "");

export async function readFields(data: Uint8Array): Promise<Field[]> {
  const task = getDocument({ data, verbosity: 0 });
  const doc = await task.promise;
  const out: Field[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    for (const a of (await page.getAnnotations()) as { fieldType?: string; fieldName?: string; fieldValue?: unknown }[]) {
      if (a.fieldType !== "Tx" || !a.fieldName || typeof a.fieldValue !== "string") continue;
      const value = ascii(a.fieldValue).trim();
      if (value) out.push({ name: key(a.fieldName), value, page: p });
    }
  }
  await task.destroy();
  return out;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const num = (s: string | undefined) => {
  const n = Number((s ?? "").replace(/[^0-9.+-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (m) => m.toUpperCase());

function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

const TIME_UNITS: Record<string, [string, string]> = {
  A: ["action", "actions"],
  BA: ["bonus action", "bonus actions"],
  R: ["reaction", "reactions"],
  M: ["minute", "minutes"],
  H: ["hour", "hours"],
};

export function castingTime(code: string) {
  const m = code.match(/^(\d+)\s*(BA|A|R|M|H)$/i);
  if (!m) return code;
  const n = Number(m[1]);
  const [one, many] = TIME_UNITS[m[2]!.toUpperCase()]!;
  return `${n} ${n === 1 ? one : many}`;
}

const feet = (s: string) => s.replace(/\bft\./g, "ft");

const SPEED_KINDS: Record<string, string> = { climbing: "climb", swimming: "swim", flying: "fly", burrowing: "burrow" };

function parseSpeed(text: string) {
  let speed = 30;
  const other: string[] = [];
  for (const m of text.matchAll(/(\d+)\s*ft\.?\s*\(([^)]+)\)/g)) {
    const kind = m[2]!.toLowerCase();
    if (kind === "walking") speed = Number(m[1]);
    else other.push(`${m[1]} ft ${SPEED_KINDS[kind] ?? kind}`);
  }
  if (!/\(/.test(text)) speed = num(text) || 30;
  return { speed, other };
}

const levelOf = (header: string) => {
  if (/cantrip/i.test(header)) return 0;
  const m = header.match(/(\d+)(st|nd|rd|th)\s+level/i);
  return m ? Number(m[1]) : null;
};

function parseSpells(fields: Field[], warnings: string[]) {
  const spells: Spell[] = [];
  const slots: number[] = [];
  const row = new Map<string, string>();
  let level: number | null = null;
  let current: string | null = null;

  const flush = () => {
    if (current === null) return;
    const name = row.get("spellName") ?? "";
    if (name && level === null) warnings.push(`Skipped ${name}: no spell level found.`);
    if (name && level !== null) {
      const ritual = /\[R\]/i.test(name);
      const clean = name.replace(/\s*\[[^\]]*\]/g, "").trim();
      const rawDuration = row.get("spellDuration") ?? "";
      const concentration = /^concentration/i.test(rawDuration);
      const duration = concentration ? rawDuration.replace(/^concentration,\s*up to/i, "Up to") : rawDuration;
      const saveHit = row.get("spellSaveHit") ?? "";
      const save = ABILITIES.find((a) => saveHit.toLowerCase().startsWith(a.id))?.id;
      const source = row.get("spellSource") ?? "";
      const spell: Spell = {
        id: slug(clean),
        name: clean,
        level,
        school: "",
        castingTime: castingTime(row.get("spellCastingTime") ?? ""),
        range: feet((row.get("spellRange") ?? "").split("/")[0]!.trim()),
        components: (row.get("spellComponents") ?? "").split(/\s*,\s*/).filter(Boolean).join(", "),
        duration,
        description: "",
      };
      if (concentration) spell.concentration = true;
      if (ritual) spell.ritual = true;
      if (save) spell.save = save;
      if (/^[+-]\d+$/.test(saveHit)) spell.attack = true;
      if (/always prepared/i.test(source) || row.get("spellPrepared") === "P") spell.alwaysPrepared = true;
      if (!spells.some((s) => s.id === spell.id)) spells.push(spell);
    }
    row.clear();
    current = null;
  };

  for (const f of fields) {
    const header = f.name.match(/^spellHeader\d+$/);
    if (header) {
      flush();
      level = levelOf(f.value);
      continue;
    }
    if (/^spellSlotHeader\d+$/.test(f.name)) {
      const n = f.value.match(/^(\d+)\s+slots?/i);
      if (n && level) slots[level - 1] = Number(n[1]);
      continue;
    }
    const m = f.name.match(/^(spell[A-Za-z]+?)(\d+)$/);
    if (!m || /^spell(CastingAbility|SaveDC|AtkBonus|CastingClass)$/.test(m[1]!)) continue;
    if (m[2] !== current) {
      flush();
      current = m[2]!;
    }
    row.set(m[1]!, f.value);
  }
  flush();
  return { spells, slots: Array.from(slots, (n) => n ?? 0) };
}

const SKIP_FEATURES = [
  /^core .* traits$/i,
  /^spellcasting$/i,
  /^pact magic$/i,
  /^ability score (improvement|increases)$/i,
  /^creature type$/i,
  /^size$/i,
  /^speed$/i,
  /subclass$/i,
  /^proficiencies$/i,
  /^hit points$/i,
  /^equipment$/i,
];

const ACTION_LINE = /^\d+\s+(action|bonus action|reaction|minute|hour)s?$/i;

interface RawFeature {
  name: string;
  section: string;
  text: string[];
  options: { name: string; text: string[] }[];
  uses: { name: string; max: number; recharge: "short" | "long" }[];
}

function sectionSource(header: string) {
  const h = header.trim();
  if (/^feats$/i.test(h)) return "Feat";
  return titleCase(h.replace(/\b(features|species traits|traits|racial traits)\b/gi, "").trim()) || "Feature";
}

function parseFeatures(text: string, className: string) {
  const raw: RawFeature[] = [];
  let section = "Feature";
  let feat: RawFeature | null = null;
  let target: string[] | null = null;
  let lastBlank = false;

  for (const line of text.split("\n").map((l) => l.trim())) {
    if (!line) {
      lastBlank = true;
      continue;
    }
    const blank = lastBlank;
    lastBlank = false;
    const header = line.match(/^===\s*(.+?)\s*===$/);
    if (header) {
      section = sectionSource(header[1]!);
      feat = null;
      target = null;
      continue;
    }
    const head = line.match(/^\*\s*(.+?)(\s+•.*)?$/);
    if (head) {
      feat = { name: head[1]!.trim(), section, text: [], options: [], uses: [] };
      raw.push(feat);
      target = feat.text;
      continue;
    }
    if (!feat) continue;
    const opt = line.match(/^\|\s*(.+)$/);
    if (opt) {
      const body = opt[1]!.trim();
      const use = body.match(/^(.+?):\s*(\d+)\s*\/\s*(short|long) rest/i);
      if (use) {
        feat.uses.push({ name: use[1]!.trim(), max: Number(use[2]), recharge: use[3]!.toLowerCase() as "short" | "long" });
        target = null;
        continue;
      }
      if (ACTION_LINE.test(body) || /:\s*\d+\s+(action|bonus action|reaction)/i.test(body)) {
        target = null;
        continue;
      }
      const option = { name: body.split(/\s+•/)[0]!.trim(), text: [] as string[] };
      feat.options.push(option);
      target = option.text;
      continue;
    }
    if (!target) continue;
    // Lines inside a paragraph are soft wraps, and a blank line starts a new paragraph.
    if (blank || target.length === 0) target.push(line);
    else target[target.length - 1] += ` ${line}`;
  }

  const features: Feature[] = [];
  const resources: Resource[] = [];
  let subclass: string | undefined;
  for (const f of raw) {
    if (new RegExp(`^${className}\\s+subclass$`, "i").test(f.name) && f.options[0]) subclass = f.options[0].name;
    for (const u of f.uses) {
      const id = slug(u.name);
      if (resources.some((r) => r.id === id)) continue;
      resources.push({ id, name: u.name, max: u.max, recharge: u.recharge, text: `From ${f.name}.` });
    }
    if (SKIP_FEATURES.some((r) => r.test(f.name))) continue;
    const withText = f.options.filter((o) => o.text.length);
    const add = (name: string, text: string[]) => {
      if (!features.some((x) => x.name === name)) features.push({ name, source: f.section, text: text.join("\n") });
    };
    if (withText.length) for (const o of withText) add(`${f.name}: ${o.name}`, o.text);
    else if (f.text.length) add(f.name, f.text);
  }
  return { features, resources, subclass };
}

function parseProficiencies(text: string) {
  const out: { label: string; items: string[] }[] = [];
  let cur: { label: string; items: string[] } | null = null;
  for (const line of text.split("\n").map((l) => l.trim())) {
    const h = line.match(/^===\s*(.+?)\s*===$/);
    if (h) {
      cur = { label: titleCase(h[1]!), items: [] };
      out.push(cur);
      continue;
    }
    if (!line || !cur) continue;
    const strip = cur.label === "Armor" ? / Armor$/ : cur.label === "Weapons" ? / Weapons$/ : null;
    cur.items.push(
      ...line
        .split(/\s*,\s*/)
        .filter(Boolean)
        .map((s) => (strip ? s.replace(strip, "") : s)),
    );
  }
  return out.filter((p) => p.items.length);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Exact SRD name first, then the longest SRD name inside it, like Half Plate in Mithral Half Plate.
function catalogMatch(name: string) {
  const lower = name.toLowerCase();
  const exact = ITEM_CATALOG.find((t) => t.name.toLowerCase() === lower);
  if (exact) return exact;
  return ITEM_CATALOG.filter((t) => t.kind !== "gear" && new RegExp(`\\b${escape(t.name.toLowerCase())}\\b`).test(lower)).sort(
    (a, b) => b.name.length - a.name.length,
  )[0];
}

// Equips the armor and shield that reproduce the sheet's Armor Class, then stores the unarmored value.
function wearToMatch(c: Character) {
  const sheet = c.ac;
  const unarmored = 10 + mod(c.abilities.dex);
  const bodies = [undefined, ...c.items.filter((i) => i.kind === "armor")];
  const shields = [undefined, ...c.items.filter((i) => i.kind === "shield")];
  for (const body of bodies) {
    for (const shield of shields) {
      if (!body && !shield) continue;
      const worn = c.items.map((i) => ({ ...i, equipped: i === body || i === shield || (i.equipped && i.kind === "weapon") }));
      if (armorClass({ ...c, ac: unarmored }, worn).total !== sheet) continue;
      c.items = worn;
      c.ac = unarmored;
      return true;
    }
  }
  return false;
}

function parseItems(fields: Map<string, Field>, all: Field[], warnings: string[]) {
  const rows: { name: string; qty: number; weight: string; page: number; attuned?: boolean }[] = [];
  for (const f of all) {
    const m = f.name.match(/^EqName(\d+)$/);
    if (m) {
      rows.push({
        name: f.value,
        qty: num(fields.get(`EqQty${m[1]}`)?.value ?? "1"),
        weight: fields.get(`EqWeight${m[1]}`)?.value ?? "",
        page: f.page,
      });
    }
    const a = f.name.match(/^AttunedName(\d+)$/);
    if (a) {
      rows.push({
        name: f.value,
        qty: num(fields.get(`AttunedQty${a[1]}`)?.value ?? "1") || 1,
        weight: fields.get(`AttunedWeight${a[1]}`)?.value ?? "",
        page: f.page,
        attuned: true,
      });
    }
  }
  // Overflow pages repeat custom items already on the main equipment page.
  const firstPage = rows[0]?.page;
  const sig = (r: (typeof rows)[number]) => `${r.name.toLowerCase()}|${r.qty}|${r.weight}`;
  const main = new Set(rows.filter((r) => r.page === firstPage).map(sig));
  const kept = rows.filter((r) => r.page === firstPage || !main.has(sig(r)));

  return kept.map((r, i): Item => {
    const item: Item = { id: `i${i + 1}`, name: r.name, qty: r.qty };
    const lb = r.weight.match(/([\d.]+)\s*lb/);
    if (lb) {
      const total = Number(lb[1]);
      const each = r.qty > 0 ? total / r.qty : total;
      item.weight = Math.round(each * 100) / 100;
    } else if (r.weight && r.weight !== "--") warnings.push(`Could not read the weight of ${r.name}.`);
    if (r.attuned) item.notes = "Attuned";
    const tpl = catalogMatch(r.name);
    if (tpl?.kind && tpl.kind !== "gear") {
      item.kind = tpl.kind;
      if (tpl.armor) item.armor = { ...tpl.armor };
      if (tpl.weapon) item.weapon = { ...tpl.weapon };
      if (tpl.name.toLowerCase() !== r.name.toLowerCase()) item.base = tpl.name;
    }
    return item;
  });
}

function parseAttacks(fields: Map<string, Field>, items: Item[], spells: Spell[]) {
  const attacks: Attack[] = [];
  const notes: string[] = [];
  for (let n = 1; n <= 40; n++) {
    const name = fields.get(n === 1 ? "WpnName" : `WpnName${n}`)?.value;
    if (!name) continue;
    const bonus = fields.get(`Wpn${n}AtkBonus`)?.value ?? "";
    const dmg = fields.get(`Wpn${n}Damage`)?.value ?? "";
    const note = fields.get(`WpnNotes${n}`)?.value ?? "";
    const dm = dmg.match(/^(.*?)\s+([A-Za-z]+)$/);
    const range = note.match(/range\s*\((\d+\/\d+)\)/i)?.[1];
    const spell = spells.find((s) => s.name.toLowerCase() === name.toLowerCase());
    const prev = attacks.findIndex((a) => a.name.toLowerCase() === name.toLowerCase());
    const twoHanded = prev >= 0 && /versatile/i.test(notes[prev] ?? "");
    const item = items.find((i) => i.name.toLowerCase() === name.toLowerCase());
    const attack: Attack = {
      name: twoHanded ? `${attacks[prev]!.name} (2H)` : name,
      bonus: /^[+-]?\d+$/.test(bonus) ? Number(bonus) : 0,
      damage: (dm ? dm[1]! : dmg).replace(/\s+/g, ""),
      type: dm ? dm[2]!.toLowerCase() : "",
      range: range ? `${range} ft` : spell ? spell.range : /reach/i.test(note) ? "10 ft" : "5 ft",
    };
    if (item) attack.itemId = item.id;
    attacks.push(attack);
    notes.push(note);
  }

  // Weapons the item catalog does not know get stats from their attack row.
  attacks.forEach((a, i) => {
    const item = items.find((x) => x.id === a.itemId);
    if (!item || item.kind || a.name.endsWith("(2H)")) return;
    const die = a.damage.match(/^\d+d\d+/)?.[0];
    if (!die) return;
    item.kind = "weapon";
    item.weapon = { damage: die, damageType: a.type };
    if (/finesse/i.test(notes[i]!)) item.weapon.finesse = true;
    if (a.range.includes("/")) item.weapon.range = a.range;
    const twoH = attacks.find((b) => b.itemId === item.id && b.name.endsWith("(2H)"));
    const vDie = twoH?.damage.match(/^\d+d\d+/)?.[0];
    if (vDie) item.weapon.versatile = vDie;
  });
  for (const a of attacks) {
    const item = items.find((x) => x.id === a.itemId);
    if (item?.kind === "weapon") item.equipped = true;
  }
  return attacks;
}

function textBlocks(fields: Map<string, Field>, all: Field[], prefix: string) {
  return all
    .filter((f) => new RegExp(`^${prefix}\\d+$`).test(f.name) && fields.get(f.name) === f)
    .sort((a, b) => num(a.name.slice(prefix.length)) - num(b.name.slice(prefix.length)))
    .map((f) => f.value)
    .join("\n");
}

const tidy = (s: string) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export function parseFields(all: Field[]): ImportResult {
  const warnings: string[] = [];
  const fields = new Map<string, Field>();
  for (const f of all) if (!fields.has(f.name)) fields.set(f.name, f);
  const get = (k: string) => fields.get(k)?.value ?? "";

  const name = get("CharacterName") || "Imported character";
  if (!get("CharacterName")) warnings.push("No character name found.");

  const classes = get("CLASSLEVEL")
    .split("/")
    .map((s) => s.trim().match(/^(.+?)\s+(\d+)$/))
    .filter((m): m is RegExpMatchArray => !!m);
  const className = classes[0]?.[1] ?? "";
  const level = classes.reduce((t, m) => t + Number(m[2]), 0) || 1;
  if (!classes.length) warnings.push("No class and level found.");
  if (classes.length > 1) warnings.push(`Multiclass found. Saved as ${className} level ${level}.`);

  const abilities = {} as Record<Ability, number>;
  for (const a of ABILITIES) {
    const v = num(get(a.id.toUpperCase()));
    if (!v) warnings.push(`No ${a.name} score found. Set to 10.`);
    abilities[a.id] = v || 10;
  }

  const saveProfs = ABILITIES.filter((a) => get(`${a.name.slice(0, 3)}Prof`)).map((a) => a.id);
  const rank = (s: Skill) => get(`${s[0]!.toUpperCase()}${s.slice(1)}Prof`).toUpperCase();
  const skillProfs = SKILLS.filter((s) => ["P", "E"].includes(rank(s.id))).map((s) => s.id);
  const skillExpertise = SKILLS.filter((s) => rank(s.id) === "E").map((s) => s.id);

  const dexMod = mod(abilities.dex);
  const init = get("Init");
  const { speed, other } = parseSpeed(get("Speed"));
  const hd = get("Total").match(/d(\d+)/g) ?? [];
  if (hd.length > 1) warnings.push(`More than one hit die type. Using ${hd[0]}.`);

  const { spells, slots } = parseSpells(all, warnings);
  const items = parseItems(fields, all, warnings);
  const attacks = parseAttacks(fields, items, spells);
  const { features, resources, subclass } = parseFeatures(textBlocks(fields, all, "FeaturesTraits"), className);

  for (const r of resources) {
    const spell = spells.find((s) => s.id === r.id);
    if (spell) {
      spell.freeCast = r.id;
      r.name = `${r.name} (free)`;
      r.text = `Cast ${spell.name} without a spell slot. Tap Free on the spell. ${r.text ?? ""}`.trim();
    }
  }

  const pb = profBonus(level);
  const ranged = attacks.find((a) => {
    const item = items.find((i) => i.id === a.itemId);
    return item?.weapon?.ranged;
  });
  const rangedBonus = ranged ? ranged.bonus - dexMod - pb : 0;

  const coins = { PP: 10, GP: 1, EP: 0.5, SP: 0.1, CP: 0.01 };
  const exact = Object.entries(coins).reduce((t, [k, v]) => t + num(get(k)) * v, 0);
  const gold = Math.floor(exact + 1e-9);
  if (exact - gold > 0.001) warnings.push("Copper, silver and electrum were rounded down into gold.");

  const ability = ABILITIES.find((a) => a.id === get("spellCastingAbility0").toLowerCase())?.id;
  const leveled = spells.filter((s) => s.level > 0 && !s.alwaysPrepared).length;

  const parts = [tidy(get("Backstory"))];
  for (const [label, k] of [
    ["Personality traits", "PersonalityTraits"],
    ["Ideals", "Ideals"],
    ["Bonds", "Bonds"],
    ["Flaws", "Flaws"],
    ["Appearance", "Appearance"],
    ["Allies and organizations", "AlliesOrganizations"],
  ] as const) {
    if (get(k)) parts.push(`${label}: ${tidy(get(k))}`);
  }
  const notes = tidy(textBlocks(fields, all, "AdditionalNotes"));
  if (notes) parts.push(`Notes:\n${notes}`);

  const character: Character = {
    id: newId(),
    rev: 1,
    name,
    race: get("RACE"),
    className,
    level,
    abilities,
    saveProfs,
    skillProfs,
    skillExpertise,
    initBonus: init ? num(init) - dexMod : 0,
    maxHp: num(get("MaxHP")),
    ac: num(get("AC")) || 10,
    speed,
    otherSpeeds: other,
    hitDie: num(hd[0]?.slice(1)) || 8,
    slots,
    spells,
    items,
    resources,
    features,
    attacks,
    gold,
    proficiencies: parseProficiencies(get("ProficienciesLang")),
    backstory: parts.filter(Boolean).join("\n\n"),
  };
  character.attacks = pinAttacks(character);
  if (!wearToMatch(character)) {
    character.acFromSheet = true;
    if (items.some((i) => i.kind === "armor" || i.kind === "shield")) {
      warnings.push(`Armor Class ${character.ac} kept from the sheet. Equip armor to work it out instead.`);
    }
  }
  if (subclass) character.subclass = subclass;
  if (get("BACKGROUND")) character.background = get("BACKGROUND");
  if (ability) character.spellcasting = ability;
  if (rangedBonus > 0) character.rangedAttackBonus = rangedBonus;
  if (ability && leveled) character.preparedMax = leveled;
  if (!character.maxHp) warnings.push("No max hit points found.");
  if (!get("AC")) warnings.push("No armor class found. Set to 10.");
  return { character, warnings };
}

export function enrichSpells(result: ImportResult, packs: ContentPack[]) {
  const known = new Map(packs.flatMap((p) => p.spells).map((s) => [s.id, s]));
  const missing: string[] = [];
  for (const s of result.character.spells) {
    const ref = known.get(s.id);
    if (!ref) {
      missing.push(s.name);
      continue;
    }
    s.school ||= ref.school;
    s.description ||= ref.description;
    if (ref.higherLevel && !s.higherLevel) s.higherLevel = ref.higherLevel;
    if (ref.damage && !s.damage) s.damage = ref.damage;
    if (ref.classes && !s.classes) s.classes = ref.classes;
  }
  if (missing.length) result.warnings.push(`No description for ${missing.join(", ")}.`);
  return result;
}

export async function readPacks(): Promise<ContentPack[]> {
  for (const dir of ["public", "dist"]) {
    const f = Bun.file(`${dir}/packs/srd-5.1.json`);
    if (await f.exists()) return [(await f.json()) as ContentPack];
  }
  return [];
}

export async function importPdf(data: Uint8Array, packs: ContentPack[] = []) {
  const fields = await readFields(data).catch(() => {
    throw new Error("Could not read this PDF.");
  });
  if (!fields.some((f) => f.name === "CharacterName" || f.name === "CLASSLEVEL")) {
    throw new Error("This PDF is not a D&D Beyond character sheet.");
  }
  return enrichSpells(parseFields(fields), packs);
}
