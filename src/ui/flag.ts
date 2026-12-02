import { useSyncExternalStore } from "react";

export function flagStore(key: string) {
  let on = false;
  try {
    on = localStorage.getItem(key) === "1";
  } catch {}
  const listeners = new Set<() => void>();
  const subscribe = (f: () => void) => {
    listeners.add(f);
    return () => listeners.delete(f);
  };
  return {
    use: () => useSyncExternalStore(subscribe, () => on),
    set(next: boolean) {
      on = next;
      try {
        if (next) localStorage.setItem(key, "1");
        else localStorage.removeItem(key);
      } catch {}
      for (const f of listeners) f();
    },
  };
}
