import { useLiveQuery } from "dexie-react-hooks";
import { db, liveCharacters } from "../model/db";
import { signOut, useAuth } from "../model/auth";
import { inCampaign } from "../model/perm";
import { Btn, Card } from "./kit";
import { href } from "./route";
import { usePlayers } from "./players";
import { CampaignList } from "./Campaign";
import { SettingsButton } from "./Display";

export function Home() {
  const { user } = useAuth();
  const characters = useLiveQuery(() => liveCharacters(), []) ?? [];
  const campaigns = useLiveQuery(() => db.campaigns.toArray(), []) ?? [];
  const { nameOf } = usePlayers();
  const mine = user ? campaigns.filter((c) => inCampaign(user, c, characters)) : [];
  const loose = characters.filter(
    (c) => (user?.admin || c.owner === user?.id) && !campaigns.some((camp) => !camp.deleted && camp.members.includes(c.id)),
  );

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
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
      {loose.length > 0 && (
        <Card title="Characters not in a campaign">
          <div className="divide-y divide-line">
            {loose.map((c) => (
              <a key={c.id} href={href.sheet(c.id)} className="block px-3 py-2.5 hover:bg-raised">
                <span className="block truncate text-[13px] font-medium">{c.name}</span>
                <span className="block truncate text-[12px] text-muted">
                  {c.race} {c.className} {c.level}
                  {c.owner !== user?.id && ` / ${nameOf(c.owner) ? `Played by ${nameOf(c.owner)}` : "No player yet"}`}
                </span>
              </a>
            ))}
          </div>
          <p className="border-t border-line px-3 py-2 text-[12px] text-faint">Ask your DM to add these to a campaign.</p>
        </Card>
      )}
    </div>
  );
}
