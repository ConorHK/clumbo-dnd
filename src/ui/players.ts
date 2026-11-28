import { useEffect, useState } from "react";
import { syncStore } from "../model/sync";

// Loads a player list and keeps retrying, so a server restart never leaves the page thinking nobody exists.
export function usePlayerList<T>(url: string): { list: T[] | null; reload: () => void } {
  const [list, setList] = useState<T[] | null>(null);
  const [tick, setTick] = useState(0);
  const reload = () => setTick((t) => t + 1);

  useEffect(() => {
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      fetch(url)
        .then((r) => (r.ok ? (r.json() as Promise<T[]>) : Promise.reject(new Error(String(r.status)))))
        .then(
          (rows) => alive && setList(rows),
          () => {
            if (alive) retry = setTimeout(load, 3000);
          },
        );
    load();
    return () => {
      alive = false;
      clearTimeout(retry);
    };
  }, [url, tick]);

  useEffect(() => {
    window.addEventListener("focus", reload);
    let last = syncStore.get();
    const off = syncStore.subscribe(() => {
      const now = syncStore.get();
      if (now === "synced" && last !== "synced") reload();
      last = now;
    });
    return () => {
      window.removeEventListener("focus", reload);
      off();
    };
  }, []);

  return { list, reload };
}

export interface Player {
  id: string;
  name: string;
}

export function usePlayers() {
  const list = usePlayerList<Player>("/api/users").list ?? [];
  return { list, nameOf: (id?: string) => list.find((p) => p.id === id)?.name };
}
