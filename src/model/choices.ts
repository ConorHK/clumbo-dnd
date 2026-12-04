import type { ContentPack, MonsterData } from "./content";
import type { Character, Feature } from "./types";
import { featureOptions, type FeatureOption } from "./options";
import { MASTERY_WEAPONS, masteredWeapons } from "./items";

export type SwapRule = "short" | "long" | "level";

export interface Choices {
  options: FeatureOption[];
  count: number;
  multi: boolean;
  rule?: SwapRule;
}

export interface ChoiceCtx {
  c: Character;
  packs: ContentPack[];
  monsters?: MonsterData[] | null;
}

const flat = (text: string) => text.replace(/\s+/g, " ");

export function swapRule(text: string): SwapRule | undefined {
  const t = flat(text);
  if (/finish a Short or Long Rest[^.]*\b(replace|change)\b/i.test(t)) return "short";
  if (/finish a Long Rest[^.]*\b(replace|change)\b/i.test(t)) return "long";
  if (/gain an? \w+ level, you can replace the (feat|chosen)/i.test(t)) return "level";
  return undefined;
}

const MASTERY_COUNTS: Record<string, [number, number][]> = {
  barbarian: [
    [1, 2],
    [4, 3],
    [10, 4],
  ],
  fighter: [
    [1, 3],
    [4, 4],
    [10, 5],
    [16, 6],
  ],
};

export function masteryCount(c: Character) {
  const table = MASTERY_COUNTS[c.className.toLowerCase()] ?? [[1, 2]];
  return table.filter(([lv]) => c.level >= lv).at(-1)![1];
}

export function beastShapes(level: number) {
  if (level >= 8) return { count: 8, cr: 1, fly: true };
  if (level >= 4) return { count: 6, cr: 0.5, fly: false };
  return { count: 4, cr: 0.25, fly: false };
}

const crText = (cr: number) => (cr === 0.125 ? "1/8" : cr === 0.25 ? "1/4" : cr === 0.5 ? "1/2" : String(cr));

function fightingStyles(f: Feature, packs: ContentPack[]): FeatureOption[] {
  const feats = packs.flatMap((p) => p.feats ?? []).filter((x) => /fighting style/i.test(x.category));
  const extra = f.text
    .split(/\n\s*\n/)
    .map((p) => p.trim().match(/^(\w+ Warrior)\.\s+(.+)$/s))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ name: m[1]!, text: m[2]! }));
  return [...feats.map((x) => ({ name: x.name, text: x.text.replace(/^Prerequisite:[^\n]*\n+/, "") })), ...extra];
}

export function choicesOf(f: Feature, ctx: ChoiceCtx): Choices | null {
  const name = f.name.toLowerCase();
  const rule = swapRule(f.text);
  if (name === "weapon mastery") {
    const options = MASTERY_WEAPONS.map((w) => ({ name: w.name, text: `${w.mastery} mastery` }));
    return { options, count: masteryCount(ctx.c), multi: true, rule: "long" };
  }
  if (name === "wild shape") {
    if (!ctx.monsters) return null;
    const shape = beastShapes(ctx.c.level);
    const options = ctx.monsters
      .filter((m) => /^beast/i.test(m.type) && m.cr <= shape.cr && (shape.fly || !/\bfly\b/i.test(m.speed)))
      .map((m) => ({ name: m.name, text: `Challenge ${crText(m.cr)}. Speed ${m.speed}.` }));
    return { options, count: shape.count, multi: true, rule: "long" };
  }
  if (/^(additional )?fighting style$/.test(name)) {
    const options = fightingStyles(f, ctx.packs);
    return options.length ? { options, count: 1, multi: false, rule } : null;
  }
  const { options } = featureOptions(f.text);
  return options.length ? { options, count: 1, multi: false, rule } : null;
}

export function picksOf(f: Feature, ch: Choices, c: Character): string[] {
  if (!ch.multi) return f.choice ? [f.choice] : [];
  if (f.picks) return f.picks;
  if (/^weapon mastery$/i.test(f.name)) {
    const have = masteredWeapons(c);
    return ch.options.filter((o) => have.has(o.name.toLowerCase())).map((o) => o.name);
  }
  return [];
}

export const withPicks = (f: Feature, ch: Choices, picks: string[]): Feature => (ch.multi ? { ...f, picks } : { ...f, choice: picks[0] });

const sourceText = (packs: ContentPack[], name: string, c: Character) => {
  const n = name.toLowerCase();
  const named = packs.flatMap((p) => p.features ?? []).filter((x) => x.name.toLowerCase() === n);
  const mine = (x: (typeof named)[number]) => x.className.toLowerCase() === c.className.toLowerCase();
  const feature = named.find(mine) ?? named[0];
  if (feature) return feature.text;
  const traits = packs.flatMap((p) => p.species ?? []).flatMap((s) => [...s.traits, ...(s.lineages ?? []).flatMap((l) => l.traits)]);
  return traits.find((t) => t.name.toLowerCase() === n)?.text;
};

export function normalize(f: Feature, ctx: ChoiceCtx): Feature {
  const split = f.name.match(/^(.+?):\s*(.+)$/);
  if (!split || f.choice) return f;
  const text = sourceText(ctx.packs, split[1]!, ctx.c);
  if (!text) return f;
  const full: Feature = { name: split[1]!.trim(), source: f.source, text };
  const ch = choicesOf(full, ctx);
  const picked = split[2]!.trim().toLowerCase();
  const option = ch?.options.find((o) => o.name.toLowerCase() === picked || o.name.toLowerCase().startsWith(`${picked} (`));
  return ch && option && !ch.multi ? { ...full, choice: option.name } : f;
}

export interface Reminder {
  feature: string;
  text: string;
}

const sentences = (text: string) =>
  flat(text)
    .split(/(?<=\.)\s+/)
    .map((s) => s.replace(/^\*\*[^*]+\*\*\s*/, ""));

export function reminders(c: Character, when: SwapRule, ctx: ChoiceCtx): Reminder[] {
  const out: Reminder[] = [];
  for (const f of c.features) {
    if (choicesOf(f, ctx)?.rule) continue;
    for (const s of sentences(f.text)) {
      const hit =
        when === "level"
          ? /^Whenever you gain (an? \w+|a new) level, you can replace/i.test(s)
          : when === "short"
            ? /^Whenever you finish a Short (or Long )?Rest, you can/i.test(s)
            : /^Whenever you finish a (Short or )?Long Rest, you can/i.test(s);
      if (hit) out.push({ feature: f.name, text: s.replace(/^Whenever you [^,]+, (\w)/, (_, l: string) => l.toUpperCase()) });
    }
  }
  return out;
}
