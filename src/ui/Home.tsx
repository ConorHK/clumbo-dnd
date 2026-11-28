import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../model/db";
import { Card } from "./kit";
import { href } from "./route";
import { ImportCard } from "./Import";
import { CampaignList } from "./Campaign";

export function Home() {
  const characters = useLiveQuery(() => db.characters.toArray(), []) ?? [];
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1 className="text-xl font-semibold tracking-tight">Clumbo DnD</h1>
      <Card title="Characters">
        <div className="divide-y divide-line">
          {characters.map((c) => (
            <a key={c.id} href={href.sheet(c.id)} className="flex items-center gap-3 px-3 py-3 hover:bg-raised">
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
                </span>
              </span>
            </a>
          ))}
        </div>
      </Card>
      <CampaignList />
      <ImportCard />
    </div>
  );
}
