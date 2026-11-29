import { useSyncExternalStore } from "react";

const KEY = "turnHelper";

function load() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

let on = load();
const listeners = new Set<() => void>();

export function setTurnHelper(next: boolean) {
  on = next;
  try {
    if (next) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {}
  for (const f of listeners) f();
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

// Off by default, so an open encounter shows only the enemies.
export const useTurnHelper = () => useSyncExternalStore(subscribe, () => on);
