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

// Turns an expression like "2d8+1d6+5" into "roll 2d8 + 1d6, then add 5".
export function howToRoll(expr: string) {
  const terms = expr.replace(/\s/g, "").match(/[+-]?[^+-]+/g) ?? [];
  const dice = terms.filter((t) => /d/i.test(t)).map((t) => t.replace(/^\+/, ""));
  const flat = terms.filter((t) => !/d/i.test(t)).reduce((sum, t) => sum + Number(t), 0);
  if (!dice.length) return `take ${flat}`;
  const tail = flat > 0 ? `, then add ${flat}` : flat < 0 ? `, then subtract ${-flat}` : "";
  return `roll ${dice.join(" + ")}${tail}`;
}
