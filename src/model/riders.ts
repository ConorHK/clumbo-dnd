import type { Character } from "./types";
import type { SheetState } from "./reduce";

export interface Rider {
  id: string;
  name: string;
  dice: string;
  // Without a type the extra damage matches the weapon's.
  type?: string;
  spellId?: string;
  oncePerTurn?: boolean;
  text: string;
}

type RiderInfo = Omit<Rider, "id" | "name" | "spellId">;

const SPELL_RIDERS: Record<string, RiderInfo> = {
  "hunters-mark": { dice: "1d6", type: "force", text: "Extra damage each time you hit the marked creature." },
  hex: { dice: "1d6", type: "necrotic", text: "Extra damage each time you hit the cursed creature." },
  "divine-favor": { dice: "1d4", type: "radiant", text: "Extra radiant damage on your weapon hits." },
};

const FEATURE_RIDERS: Record<string, RiderInfo> = {
  "colossus slayer": {
    dice: "1d8",
    oncePerTurn: true,
    text: "Tick this when the target is already hurt.",
  },
};

export function ridersFor(c: Character, s: SheetState): Rider[] {
  const fromSpells = s.spells
    .filter((sp) => SPELL_RIDERS[sp.id])
    .map((sp) => ({ ...SPELL_RIDERS[sp.id]!, id: sp.id, name: sp.name, spellId: sp.id }));
  const fromFeatures = c.features.flatMap((f) => {
    const key = Object.keys(FEATURE_RIDERS).find((k) => `${f.name} ${f.choice ?? ""}`.toLowerCase().includes(k));
    const name = f.choice ?? f.name.replace(/^.*?:\s*/, "");
    return key ? [{ ...FEATURE_RIDERS[key]!, id: `feature-${key}`, name }] : [];
  });
  return [...fromSpells, ...fromFeatures];
}

export const critExpr = (expr: string) => expr.replace(/(\d*)d(\d+)/g, (_, n: string, d: string) => `${Number(n || 1) * 2}d${d}`);
