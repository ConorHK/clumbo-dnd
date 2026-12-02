import { useCallback, useEffect, useRef, useState } from "react";
import { syncStore } from "../model/sync";

export function usePlayerList<T>(url: string): { list: T[] | null; reload: () => void } {
  const [list, setList] = useState<T[] | null>(null);
  const attempt = useRef(0);
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reload = useCallback(() => {
    const mine = ++attempt.current;
    clearTimeout(retry.current);
    fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<T[]>) : Promise.reject(new Error(String(r.status)))))
      .then(
        (rows) => mine === attempt.current && setList(rows),
        () => {
          if (mine === attempt.current) retry.current = setTimeout(reload, 3000);
        },
      );
  }, [url]);

  useEffect(() => {
    reload();
    return () => {
      attempt.current++;
      clearTimeout(retry.current);
    };
  }, [reload]);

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
  }, [reload]);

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
