// Builds public/packs/srd-5.2-monsters.json from the 5e-bits 2024 SRD monster export.
// Usage: bun scripts/build-srd52-monsters.ts <directory holding 5e-SRD-Monsters.json>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ContentPack, MonsterBlock, MonsterData } from "../src/model/content";

interface Usage {
  type: string;
  times?: number;
  dice?: string;
  min_value?: number;
  rest_types?: string[];
}

interface SrdBlock {
  name: string;
  desc: string;
  usage?: Usage | null;
}

interface SrdMonster {
  index: string;
  name: string;
  size: string;
  type: string;
  subtype?: string;
  alignment: string;
  armor_class: { value: number }[];
  hit_points: number;
  hit_dice: string;
  hit_points_roll?: string;
  speed: Record<string, string | boolean>;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  proficiencies: { value: number; proficiency: { name: string } }[];
  damage_resistances: string[];
  damage_immunities: string[];
  damage_vulnerabilities: string[];
  condition_immunities: { name: string }[];
  senses: Record<string, string | number>;
  languages: string;
  challenge_rating: number;
  xp: number;
  special_abilities?: SrdBlock[] | null;
  actions?: SrdBlock[] | null;
  bonus_actions?: SrdBlock[] | null;
  reactions?: SrdBlock[] | null;
  legendary_actions?: SrdBlock[] | null;
}

const dir = process.argv[2];
if (!dir) throw new Error("Pass the directory that holds 5e-SRD-Monsters.json");
const srd: SrdMonster[] = JSON.parse(readFileSync(join(dir, "5e-SRD-Monsters.json"), "utf8"));

const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

function usage(u?: Usage | null) {
  if (!u) return "";
  if (u.type === "recharge on roll") return ` (Recharge ${u.min_value === 6 ? "6" : `${u.min_value}-6`})`;
  if (u.type === "per day") return ` (${u.times}/Day)`;
  if (u.type === "recharge after rest") return " (Recharges after a rest)";
  return "";
}

const blocks = (list?: SrdBlock[] | null): MonsterBlock[] =>
  (list ?? []).map((b) => ({ name: b.name + usage(b.usage), text: b.desc.trim() }));

const profs = (m: SrdMonster, prefix: string) =>
  m.proficiencies
    .filter((p) => p.proficiency.name.startsWith(prefix))
    .map((p) => `${p.proficiency.name.slice(prefix.length)} ${sign(p.value)}`)
    .join(", ");

const titled = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const monsters: MonsterData[] = srd.map((m) => {
  const speed = Object.entries(m.speed)
    .filter(([k, v]) => typeof v === "string" && k !== "hover")
    .map(([k, v]) => (k === "walk" ? String(v) : `${k} ${v}`))
    .join(", ");
  const senses = Object.entries(m.senses)
    .map(([k, v]) => (k === "passive_perception" ? `Passive Perception ${v}` : `${titled(k)} ${v}`))
    .join(", ");
  const out: MonsterData = {
    id: m.index,
    name: m.name,
    size: m.size,
    type: m.subtype ? `${m.type} (${m.subtype})` : m.type,
    alignment: m.alignment,
    ac: m.armor_class[0]?.value ?? 10,
    hp: m.hit_points,
    hitDice: m.hit_points_roll ?? m.hit_dice,
    speed,
    abilities: {
      str: m.strength,
      dex: m.dexterity,
      con: m.constitution,
      int: m.intelligence,
      wis: m.wisdom,
      cha: m.charisma,
    },
    cr: m.challenge_rating,
    xp: m.xp,
    senses,
    languages: m.languages,
    resist: m.damage_resistances,
    immune: m.damage_immunities,
    vulnerable: m.damage_vulnerabilities,
    conditionImmune: m.condition_immunities.map((c) => c.name),
    traits: blocks(m.special_abilities),
    actions: blocks(m.actions),
  };
  const saves = profs(m, "Saving Throw: ");
  const skills = profs(m, "Skill: ");
  if (saves) out.saves = saves;
  if (skills) out.skills = skills;
  for (const [k, list] of [
    ["bonusActions", m.bonus_actions],
    ["reactions", m.reactions],
    ["legendary", m.legendary_actions],
  ] as const) {
    if (list?.length) out[k] = blocks(list);
  }
  return out;
});

const pack: ContentPack = {
  id: "srd-5.2-monsters",
  name: "System Reference Document 5.2 monsters",
  attribution:
    "This work includes material from the System Reference Document 5.2 by Wizards of the Coast LLC, licensed under CC BY 4.0. Data converted from the 5e-bits database (MIT).",
  spells: [],
  monsters,
};

mkdirSync("public/packs", { recursive: true });
writeFileSync("public/packs/srd-5.2-monsters.json", JSON.stringify(pack));
console.log(`wrote ${monsters.length} monsters`);
