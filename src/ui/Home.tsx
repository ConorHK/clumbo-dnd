import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveCharacters } from "../model/db";
import { signOut, useAuth } from "../model/auth";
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

export function Home() {
  const { user } = useAuth();
  const characters = useLiveQuery(() => liveCharacters(), []) ?? [];
  const players = usePlayers();
  const nameOf = (id?: string) => players.find((p) => p.id === id)?.name;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Clumbo DnD</h1>
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span>{user?.name}</span>
          {user?.admin && (
            <a href={href.admin} className="rounded-md px-2 py-1 font-medium text-accent hover:bg-raised">
              Admin
            </a>
          )}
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
