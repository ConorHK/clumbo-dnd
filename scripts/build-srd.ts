// Builds public/packs/srd-5.1.json from the 5e-bits SRD spell export.
// Usage: bun scripts/build-srd.ts <path to 5e-SRD-Spells.json>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Ability, Spell } from "../src/model/types";
import type { ContentPack } from "../src/model/content";

interface SrdSpell {
  index: string;
  name: string;
  desc: string[];
  higher_level?: string[];
  range: string;
  components: string[];
  ritual: boolean;
  duration: string;
  concentration: boolean;
  casting_time: string;
  level: number;
  attack_type?: string | null;
  damage?: {
    damage_type?: { name: string };
    damage_at_slot_level?: Record<string, string>;
    damage_at_character_level?: Record<string, string>;
  }[] | null;
  dc?: { dc_type: { index: string } } | null;
  school: { name: string };
  classes: { name: string }[];
}

const src = process.argv[2];
if (!src) throw new Error("pass the path to 5e-SRD-Spells.json");
const raw: SrdSpell[] = JSON.parse(readFileSync(src, "utf8"));

const shortRange = (r: string) => r.replace(/ feet/g, " ft").replace(/ foot/g, " ft");

function damageOf(s: SrdSpell) {
  const d = s.damage?.[0];
  if (!d) return undefined;
  const dice = d.damage_at_slot_level?.[String(s.level)] ?? d.damage_at_character_level?.["1"];
  if (!dice) return undefined;
  return d.damage_type ? `${dice} ${d.damage_type.name.toLowerCase()}` : dice;
}

const spells: Spell[] = raw.map((s) => {
  const spell: Spell = {
    id: s.index,
    name: s.name,
    level: s.level,
    school: s.school.name,
    castingTime: s.casting_time,
    range: shortRange(s.range),
    components: s.components.join(", "),
    duration: s.duration,
    description: s.desc.join("\n\n"),
    classes: s.classes.map((c) => c.name),
  };
  if (s.concentration) spell.concentration = true;
  if (s.ritual) spell.ritual = true;
  if (s.attack_type) spell.attack = true;
  if (s.dc) spell.save = s.dc.dc_type.index as Ability;
  const damage = damageOf(s);
  if (damage) spell.damage = damage;
  if (s.higher_level?.length) spell.higherLevel = s.higher_level.join("\n\n");
  return spell;
});

const pack: ContentPack = {
  id: "srd-5.1",
  name: "System Reference Document 5.1",
  attribution:
    "This work includes material from the System Reference Document 5.1 by Wizards of the Coast LLC, licensed under CC BY 4.0. Data converted from the 5e-bits database (MIT).",
  spells,
};

mkdirSync("public/packs", { recursive: true });
writeFileSync("public/packs/srd-5.1.json", JSON.stringify(pack));
console.log(`wrote ${spells.length} spells`);
