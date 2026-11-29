import type { Character } from "./types";
import type { SheetState } from "./reduce";
import { ABILITIES, SKILLS } from "./rules";
import { resourcesOf } from "./resources";
import { baseOf, itemSummary, liveAttack, weaponAttacks } from "./items";
import { CONCEPTS, SYNONYMS } from "./synonyms";

export type FindTab = "actions" | "spells" | "inventory" | "features" | "skills";

export interface Entry {
  key: string;
  label: string;
  kind: string;
  tab?: FindTab;
  words: string[];
  phrases: string[];
  text: string;
}

const tokens = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function entry(key: string, label: string, kind: string, tab: FindTab | undefined, text = ""): Entry {
  const concepts = CONCEPTS.filter((c) => c.triggers.test(`${label} ${text}`)).flatMap((c) => c.words);
  const words = [...new Set([...tokens(label), ...(SYNONYMS[key] ?? []).flatMap(tokens), ...concepts])];
  return { key, label, kind, tab, words, phrases: (SYNONYMS[key] ?? []).map((p) => p.toLowerCase()), text: text.toLowerCase() };
}

// Everything on one character's sheet that search can jump to.
export function buildIndex(c: Character, s: SheetState, readySpell: (id: string) => boolean): Entry[] {
  const out: Entry[] = [];
  for (const sk of SKILLS) out.push(entry(`skill:${sk.id}`, sk.name, "Skill", "skills"));
  for (const a of ABILITIES) {
    out.push(entry(`ability:${a.id}`, a.name, "Ability", undefined));
    out.push(entry(`save:${a.id}`, `${a.name} save`, "Saving throw", "skills"));
  }
  for (const p of ["perception", "insight", "investigation"]) {
    out.push(entry(`passive:${p}`, `Passive ${p[0]!.toUpperCase()}${p.slice(1)}`, "Passive score", "skills"));
  }
  const stats: [string, string, string, FindTab?][] = [
    ["stat:ac", "Armor Class", "Stat"],
    ["stat:initiative", "Initiative", "Stat"],
    ["stat:speed", "Speed", "Stat"],
    ["stat:proficiency", "Proficiency Bonus", "Stat"],
    ["stat:hp", "Hit Points", "Stat"],
    ["stat:hitDice", "Hit Dice", "Stat"],
    ["stat:inspiration", "Heroic Inspiration", "Stat"],
    ["stat:conditions", "Conditions", "Stat"],
    ["stat:shortRest", "Short rest", "Rest"],
    ["stat:longRest", "Long rest", "Rest"],
    ["stat:gold", "Gold", "Inventory", "inventory"],
  ];
  if (c.spellcasting) stats.push(["stat:spellDc", "Spell Save DC", "Stat"], ["stat:spellAttack", "Spell Attack Bonus", "Stat"]);
  for (const [key, label, kind, tab] of stats) out.push(entry(key, label, kind, tab));

  for (const a of [...c.attacks.map((x) => liveAttack(c, s.items, x)), ...weaponAttacks(c, s.items)]) {
    out.push(entry(`attack:${a.name}`, a.name, "Attack", "actions", `${a.type} ${a.damage}`));
  }
  for (const sp of s.spells.filter((x) => readySpell(x.id))) {
    const level = sp.level ? `level ${sp.level} spell` : "cantrip";
    out.push(entry(`spell:${sp.id}`, sp.name, sp.level ? "Spell" : "Cantrip", "spells", `${level} ${sp.school} ${sp.damage ?? ""} ${sp.description}`));
  }
  for (const i of s.items) {
    out.push(entry(`item:${i.id}`, i.name, "Item", "inventory", `${baseOf(i) ?? ""} ${itemSummary(i)} ${i.description ?? ""} ${i.notes ?? ""}`));
  }
  for (const f of c.features) out.push(entry(`feature:${f.name}`, f.name, "Feature", "features", f.text));
  for (const r of resourcesOf(c)) {
    if (!c.features.some((f) => f.name === r.name)) out.push(entry(`resource:${r.id}`, r.name, "Uses", "features", r.text ?? ""));
  }
  for (const e of s.effects) out.push(entry("stat:conditions", e.def.name, "Condition", undefined, e.def.text));
  return out;
}

// One typo allowed in words of five letters or more.
function near(a: string, b: string) {
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function score(e: Entry, q: string, qt: string[]) {
  const label = e.label.toLowerCase();
  let total = label === q ? 100 : e.phrases.includes(q) ? 90 : label.startsWith(q) ? 70 : label.includes(q) ? 50 : 0;
  const own = tokens(e.label);
  for (const t of qt) {
    if (own.some((w) => w.startsWith(t))) total += 30;
    else if (e.words.some((w) => w.startsWith(t))) total += 18;
    else if (own.some((w) => near(t, w)) || e.words.some((w) => near(t, w))) total += 12;
    else if (t.length > 2 && e.text.includes(t)) total += 6;
    else return 0;
  }
  return total;
}

export function search(index: Entry[], query: string, limit = 8) {
  const q = query.trim().toLowerCase();
  const qt = tokens(q);
  if (!qt.length) return [];
  const seen = new Set<string>();
  return index
    .map((e) => ({ e, n: score(e, q, qt) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.e)
    .filter((e) => !seen.has(`${e.key}|${e.label}`) && seen.add(`${e.key}|${e.label}`))
    .slice(0, limit);
}
