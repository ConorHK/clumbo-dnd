import { useSyncExternalStore } from "react";

const KEY = "appRolls";

function load() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

let appRolls = load();
const listeners = new Set<() => void>();

export function setAppRolls(on: boolean) {
  appRolls = on;
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {}
  for (const f of listeners) f();
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

// Off by default: the sheet shows what to roll so players use their own dice.
export const useAppRolls = () => useSyncExternalStore(subscribe, () => appRolls);

// Adds several expressions into dice and a flat number: "1d8+4" and "1d8" become 2d8 and 4.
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
