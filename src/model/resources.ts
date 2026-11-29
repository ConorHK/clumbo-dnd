import type { Character, Resource } from "./types";

const COUNTS: Record<string, number> = { once: 1, twice: 2, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

const USES = /\b(once|twice|\d+|one|two|three|four|five|six)(?:\s+times?)?\s+per\s+(long|short)\s+rest\b/i;

// Features that say how often they work, like "2 times per Long Rest", become trackable uses.
export function resourcesOf(c: Character): Resource[] {
  const extra: Resource[] = [];
  for (const f of c.features) {
    const m = f.text.match(USES);
    if (!m) continue;
    const id = `feature-${f.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const name = f.name.toLowerCase();
    const covered = c.resources.some((r) => r.id === id || r.name.toLowerCase().startsWith(name) || r.text?.toLowerCase().includes(`from ${name}.`));
    if (covered) continue;
    const word = m[1]!.toLowerCase();
    extra.push({ id, name: f.name, max: COUNTS[word] ?? Number(word), recharge: m[2]!.toLowerCase() as "long" | "short", text: f.text });
  }
  return [...c.resources, ...extra];
}
