import type { Ability, Character } from "./types";
import type { ClassData, ContentPack, FeatureData, SubclassData } from "./content";
import { mod } from "./rules";

export const classFor = (packs: ContentPack[], name: string) =>
  packs.flatMap((p) => p.classes ?? []).find((c) => c.name.toLowerCase() === name.toLowerCase());

export const subclassesFor = (packs: ContentPack[], cls: ClassData): SubclassData[] =>
  packs.flatMap((p) => p.subclasses ?? []).filter((s) => s.className.toLowerCase() === cls.name.toLowerCase());

export const averageHp = (hitDie: number, con: number) => Math.max(1, hitDie / 2 + 1 + mod(con));

// The rules list "Ranger Subclass" at each subclass level as a marker; the subclass's own features replace it.
const isSubclassMarker = (f: FeatureData) => !f.subclass && /\bsubclass\b/i.test(f.name);

// Features the class grants at a level, plus the chosen subclass's features at that level.
export function featuresAt(packs: ContentPack[], cls: ClassData, level: number, subclass?: string): FeatureData[] {
  const all = packs.flatMap((p) => p.features ?? []);
  const row = cls.levels[level - 1];
  const fromClass = (row?.features ?? [])
    .map((id) => all.find((f) => f.id === id))
    .filter((f): f is FeatureData => !!f && !f.subclass && !isSubclassMarker(f));
  const fromSubclass = subclass
    ? all.filter(
        (f) =>
          f.subclass?.toLowerCase() === subclass.toLowerCase() &&
          f.level === level &&
          f.className.toLowerCase() === cls.name.toLowerCase(),
      )
    : [];
  return [...fromClass, ...fromSubclass];
}

export const grantsAsi = (features: FeatureData[]) => features.some((f) => /ability score improvement/i.test(f.name));

export interface LevelChoice {
  hp: number;
  subclass?: string;
  asi?: Partial<Record<Ability, number>>;
  // Chosen option per gained feature name, for features like Defensive Tactics.
  options?: Record<string, string>;
}

export function applyLevel(c: Character, packs: ContentPack[], cls: ClassData, choice: LevelChoice): Character {
  const to = c.level + 1;
  const row = cls.levels[to - 1];
  if (!row) throw new Error(`${cls.name} has no level ${to}`);
  const subclass = choice.subclass ?? c.subclass;
  const gained = featuresAt(packs, cls, to, subclass);

  const abilities = { ...c.abilities };
  for (const [a, n] of Object.entries(choice.asi ?? {}) as [Ability, number][]) abilities[a] = Math.min(20, abilities[a] + n);
  // A higher Constitution modifier raises HP for every level already gained, not just this one.
  const conGain = (mod(abilities.con) - mod(c.abilities.con)) * c.level;

  return {
    ...c,
    rev: (c.rev ?? 0) + 1,
    level: to,
    subclass,
    abilities,
    maxHp: c.maxHp + choice.hp + conGain,
    slots: row.slots.length ? row.slots : c.slots,
    preparedMax: row.prepared ?? c.preparedMax,
    features: [
      ...c.features,
      ...gained
        .filter((f) => !/ability score improvement/i.test(f.name))
        .map((f) => ({
          name: f.name,
          source: `${f.subclass ?? cls.name} ${to}`,
          text: f.text,
          ...(choice.options?.[f.name] && { choice: choice.options[f.name] }),
        })),
    ],
  };
}

