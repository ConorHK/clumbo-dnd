import type { SheetState } from "./reduce";
import type { Character } from "./types";

export const BONUS_ACTION = /\bbonus action\b/i;
export const REACTION = /\breaction\b/i;

export const isBonus = (castingTime: string) => /bonus/i.test(castingTime);
export const isReaction = (castingTime: string) => /reaction/i.test(castingTime);
export const isAction = (castingTime: string) => /^(1 )?action/i.test(castingTime.trim());

export function featuresUsing(c: Character, s: SheetState, re: RegExp) {
  const spellNames = new Set(s.spells.map((sp) => sp.name.toLowerCase()));
  return c.features.filter((f) => re.test(f.text) && !spellNames.has(f.name.toLowerCase()));
}

export const itemsUsing = (s: SheetState, re: RegExp) => s.items.filter((i) => i.equipped && i.qty > 0 && re.test(i.description ?? ""));
