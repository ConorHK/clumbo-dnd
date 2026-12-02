import { flagStore } from "./flag";

const appRolls = flagStore("appRolls");

export const setAppRolls = appRolls.set;
export const useAppRolls = appRolls.use;

export function sumParts(exprs: string[]) {
  const dice = new Map<number, number>();
  let flat = 0;
  for (const expr of exprs) {
    for (const t of expr.replace(/\s/g, "").match(/[+-]?[^+-]+/g) ?? []) {
      const m = t.match(/^\+?(\d*)d(\d+)$/i);
      if (m) dice.set(Number(m[2]), (dice.get(Number(m[2])) ?? 0) + Number(m[1] || 1));
      else if (/^[+-]?\d+$/.test(t)) flat += Number(t);
    }
  }
  const sorted = [...dice].sort((a, b) => b[0] - a[0]);
  return { dice: sorted.map(([sides, n]) => `${n}d${sides}`).join(" + "), sides: sorted[0]?.[0] ?? 0, flat };
}

export function sumRoll(exprs: string[]) {
  const { dice, flat } = sumParts(exprs);
  if (!dice) return `Total: ${flat}`;
  return `Roll ${dice}${flat > 0 ? `, add: ${flat}` : flat < 0 ? `, subtract: ${-flat}` : ""}`;
}
