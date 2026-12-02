import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveEvents } from "../model/db";
import { derive, type SheetState } from "../model/reduce";
import { ABILITIES, SKILLS, initiative, passive, profBonus, saveBonus, sign, skillBonus, spellAttack, spellDc, abilityMod } from "../model/rules";
import { armorClass } from "../model/items";
import { speedOf } from "../model/effects";
import { allEffects } from "./roller";
import { SYNONYMS } from "../model/synonyms";
import type { Campaign, Character } from "../model/types";
import { Card, SearchIcon } from "./kit";

interface Stat {
  id: string;
  label: string;
  words: string[];
  value: (c: Character, s: SheetState) => { n: number; text: string } | null;
}

const num = (n: number) => ({ n, text: String(n) });
const bonus = (n: number) => ({ n, text: sign(n) });
const feet = (n: number) => ({ n, text: `${n} ft` });
const darkvision = (c: Character) =>
  Math.max(0, ...c.features.map((f) => Number(`${f.name} ${f.text}`.match(/darkvision[^.]*?(\d+)\s*(?:ft|feet)/i)?.[1] ?? 0)));

const STATS: Stat[] = [
  ...SKILLS.flatMap((sk): Stat[] => {
    const words = [sk.name.toLowerCase(), ...(SYNONYMS[`skill:${sk.id}`] ?? [])];
    return [
      { id: `passive:${sk.id}`, label: `Passive ${sk.name}`, words: ["passive", ...words], value: (c) => num(passive(c, sk.id)) },
      { id: `skill:${sk.id}`, label: `${sk.name} check`, words: ["check", "skill", ...words], value: (c) => bonus(skillBonus(c, sk)) },
    ];
  }),
  ...ABILITIES.flatMap((a): Stat[] => [
    {
      id: `save:${a.id}`,
      label: `${a.name} save`,
      words: ["save", "saving throw", a.name.toLowerCase(), a.id],
      value: (c) => bonus(saveBonus(c, a.id)),
    },
    {
      id: `check:${a.id}`,
      label: `${a.name} check`,
      words: ["check", "ability", a.name.toLowerCase(), a.id],
      value: (c) => bonus(abilityMod(c, a.id)),
    },
    { id: `score:${a.id}`, label: `${a.name} score`, words: ["score", "ability", a.name.toLowerCase(), a.id], value: (c) => num(c.abilities[a.id]) },
  ]),
  {
    id: "ac",
    label: "Armor Class",
    words: ["armor class", "ac", "defense", "defence", "armour"],
    value: (c, s) => num(armorClass(c, s.items).total),
  },
  { id: "init", label: "Initiative", words: ["initiative", "init", "combat", "order"], value: (c) => bonus(initiative(c)) },
  {
    id: "hp",
    label: "Hit points now",
    words: ["hit points", "hp", "health", "wounded", "damage"],
    value: (c, s) => ({ n: s.hp, text: `${s.hp} of ${c.maxHp}` }),
  },
  {
    id: "speed",
    label: "Speed",
    words: ["speed", "move", "movement", "fast", "run"],
    value: (c, s) => feet(speedOf(c.speed, allEffects(s), s.exhaustion)),
  },
  {
    id: "dc",
    label: "Spell save difficulty",
    words: ["spell save", "dc", "difficulty", "spell"],
    value: (c) => (spellDc(c) === null ? null : num(spellDc(c)!)),
  },
  {
    id: "spellatk",
    label: "Spell attack bonus",
    words: ["spell attack", "spell", "attack"],
    value: (c) => (spellAttack(c) === null ? null : bonus(spellAttack(c)!)),
  },
  { id: "prof", label: "Proficiency bonus", words: ["proficiency", "prof"], value: (c) => bonus(profBonus(c.level)) },
  { id: "level", label: "Level", words: ["level", "lvl"], value: (c) => num(c.level) },
  {
    id: "dark",
    label: "Darkvision",
    words: ["darkvision", "dark", "night", "see in the dark", "vision"],
    value: (c) => ({ n: darkvision(c), text: darkvision(c) ? `${darkvision(c)} ft` : "None" }),
  },
];

export function matches(q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored = STATS.map((st) => {
    const label = st.label.toLowerCase();
    const all = words.every((w) => label.includes(w) || st.words.some((x) => x.startsWith(w)));
    return { st, score: all ? (words.every((w) => label.includes(w)) ? 2 : 1) : 0 };
  });
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.st)
    .slice(0, 8);
}

export function PartyLookup({ campaign }: { campaign: Campaign }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Stat | null>(null);
  const party = useLiveQuery(async () => {
    const chars = (await db.characters.bulkGet(campaign.members)).filter((c): c is Character => !!c && !c.deleted);
    return Promise.all(
      chars.map(async (c) => ({
        c,
        s: derive(
          c,
          (await liveEvents(c.id)).map((r) => r.ev),
        ),
      })),
    );
  }, [campaign.members]);
  const found = useMemo(() => matches(q), [q]);
  const rows = picked && party ? party.map(({ c, s }) => ({ c, v: picked.value(c, s) })).sort((a, b) => (b.v?.n ?? -999) - (a.v?.n ?? -999)) : [];
  const top = rows[0]?.v?.n;

  return (
    <Card title="Party lookup" tour="lookup">
      <div className="flex flex-col gap-2 p-2">
        <div className="relative">
          <SearchIcon className="size-4" />
          <input
            type="search"
            aria-label="Search a stat"
            title="Search a stat, like perception or armor"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPicked(null);
            }}
            className="h-9 w-full border border-line bg-bg pl-9 pr-2 text-[13px] outline-none focus:border-accent"
          />
        </div>
        {q && !picked && (
          <div className="flex flex-wrap gap-1.5">
            {found.length === 0 && <span className="text-[12px] text-muted">No matching stats</span>}
            {found.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setPicked(st)}
                className="border border-line px-2 py-1 text-[13px] hover:border-accent hover:text-accent"
              >
                {st.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {picked && (
        <div className="border-t border-line">
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[13px] font-semibold">{picked.label}</span>
            <button type="button" onClick={() => setPicked(null)} className="text-[12px] text-accent">
              Other stats
            </button>
          </div>
          <div className="divide-y divide-line border-t border-line">
            {rows.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
            {rows.map(({ c, v }) => (
              <div key={c.id} className="flex items-center justify-between px-3 py-2">
                <span className="text-[13px]">{c.name}</span>
                <span className={`text-[15px] tabular-nums ${v && v.n === top ? "font-semibold text-accent" : ""}`}>{v?.text ?? "None"}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
