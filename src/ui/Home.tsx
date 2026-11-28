import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getMeta, setMeta } from "../model/db";
import { scheduleSync } from "../model/sync";
import { signOut, useAuth } from "../model/auth";
import type { Character } from "../model/types";
import { Btn, Card } from "./kit";
import { href } from "./route";
import { ImportCard } from "./Import";
import { CampaignList } from "./Campaign";

interface Player {
  id: string;
  name: string;
}

function usePlayers() {
  const [players, setPlayers] = useState<Player[]>([]);
  useEffect(() => {
    const load = () =>
      fetch("/api/users")
        .then((r) => (r.ok ? r.json() : []))
        .then(setPlayers, () => {});
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, []);
  return players;
}

async function assignOwner(c: Character, owner: string) {
  await db.characters.put({ ...c, owner: owner || undefined, rev: (c.rev ?? 0) + 1 });
  const pending = await getMeta<string[]>("pendingChars", []);
  await setMeta("pendingChars", [...new Set([...pending, c.id])]);
  scheduleSync();
}

export function Home() {
  const { user } = useAuth();
  const characters = useLiveQuery(() => db.characters.toArray(), []) ?? [];
  const players = usePlayers();
  const nameOf = (id?: string) => players.find((p) => p.id === id)?.name;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Clumbo DnD</h1>
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span>
            {user?.name}
            {user?.admin && " (admin)"}
          </span>
          <Btn variant="ghost" className="h-7" onClick={() => signOut()}>
            Sign out
          </Btn>
        </div>
      </div>
      <Card title="Characters">
        <div className="divide-y divide-line">
          {characters.map((c) => (
            <div key={c.id} className="flex items-center gap-3 px-3 py-3">
              <a href={href.sheet(c.id)} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-raised text-sm font-semibold text-muted">
                  {c.name
                    .split(/\s+/)
                    .map((w) => w[0])
                    .join("")
                    .slice(0, 2)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{c.name}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {c.race} {c.className} {c.level}
                    {" / "}
                    {c.owner === user?.id ? "Yours" : nameOf(c.owner) ? `Played by ${nameOf(c.owner)}` : "No player yet"}
                  </span>
                </span>
              </a>
              {user?.admin && (
                <select
                  value={c.owner ?? ""}
                  onChange={(e) => assignOwner(c, e.target.value)}
                  title="Player"
                  className="h-8 w-28 rounded-md border border-line bg-bg px-1 text-[12px] outline-none"
                >
                  <option value="">No player</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
        <a href={href.create} className="block border-t border-line px-3 py-2.5 text-[13px] font-medium text-accent hover:bg-raised">
          Create a character
        </a>
      </Card>
      <CampaignList />
      <ImportCard />
    </div>
  );
}
