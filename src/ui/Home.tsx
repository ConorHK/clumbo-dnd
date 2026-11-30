import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveCharacters } from "../model/db";
import { signOut, useAuth } from "../model/auth";
import { inCampaign } from "../model/perm";
import { Btn, Card } from "./kit";
import { href } from "./route";
import { usePlayers } from "./players";
import { CampaignList } from "./Campaign";
import { SettingsButton } from "./Display";
import { startTour } from "./Tour";

export function Home() {
  const { user } = useAuth();
  const characters = useLiveQuery(() => liveCharacters(), []) ?? [];
  const campaigns = useLiveQuery(() => db.campaigns.toArray(), []) ?? [];
  const { nameOf } = usePlayers();
  const mine = user ? campaigns.filter((c) => inCampaign(user, c, characters)) : [];
  const campaignOf = (id: string) => campaigns.find((camp) => !camp.deleted && camp.members.includes(id));
  const own = characters.filter((c) => !!user && c.owner === user.id);
  // Admins also see characters nobody plays yet, so they can hand them out.
  const loose = characters.filter((c) => user?.admin && c.owner !== user.id && !campaignOf(c.id));
  const runs = mine.some((c) => c.dm === user?.id);
  const welcome = !!user && !user.welcomed && (runs || own.length > 0);
  useEffect(() => {
    if (welcome) void startTour();
  }, [welcome]);

  return (
    <div data-tour="page" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="whitespace-nowrap text-xl font-semibold tracking-tight">Clumbo DnD</h1>
        <div className="flex flex-wrap items-center justify-end gap-2 whitespace-nowrap text-[12px] text-muted">
          <SettingsButton />
          <span>{user?.name}</span>
          {user?.admin && (
            <a href={href.admin} className="px-2 py-1 font-medium text-accent hover:bg-raised">
              Admin
            </a>
          )}
          <Btn variant="ghost" className="h-7" onClick={() => signOut()}>
            Sign out
          </Btn>
        </div>
      </div>
      <CampaignList campaigns={mine} characters={characters} nameOf={nameOf} />
      <Card title="Your characters" tour="characters">
        <div className="divide-y divide-line">
          {own.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
          {own.map((c) => (
            <a key={c.id} href={href.sheet(c.id)} className="block px-3 py-2.5 even:bg-raised/20 hover:bg-raised">
              <span className="block truncate text-[14px] font-medium">{c.name}</span>
              <span className="block truncate text-[12px] text-muted">
                {c.race} {c.className} {c.level} / {campaignOf(c.id)?.name ?? "Not in a campaign"}
              </span>
            </a>
          ))}
        </div>
      </Card>
      {loose.length > 0 && (
        <Card title="Characters not in a campaign">
          <div className="divide-y divide-line">
            {loose.map((c) => (
              <a key={c.id} href={href.sheet(c.id)} className="block px-3 py-2.5 even:bg-raised/20 hover:bg-raised">
                <span className="block truncate text-[13px] font-medium">{c.name}</span>
                <span className="block truncate text-[12px] text-muted">
                  {c.race} {c.className} {c.level}
                  {c.owner !== user?.id && ` / ${nameOf(c.owner) ? `Played by ${nameOf(c.owner)}` : "No player yet"}`}
                </span>
              </a>
            ))}
          </div>
          <p className="border-t border-line px-3 py-2 text-[12px] text-faint">Add these to a campaign from its Campaign settings tab.</p>
        </Card>
      )}
    </div>
  );
}
