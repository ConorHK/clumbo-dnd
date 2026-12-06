import { useCallback, useEffect, useState } from "react";
import type { AuditRow } from "../model/audit";
import type { Campaign } from "../model/types";
import { Btn, Card, fieldInput } from "./kit";

const when = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

async function fetchPage(campaign: string, user: string, before?: number) {
  const q = new URLSearchParams();
  if (campaign) q.set("campaign", campaign);
  if (user) q.set("user", user);
  if (before) q.set("before", String(before));
  const res = await fetch(`/api/admin/audit?${q}`);
  if (!res.ok) throw new Error("Could not load activity.");
  return (await res.json()) as AuditRow[];
}

export function ActivityCard({ campaigns, players }: { campaigns: Campaign[]; players: { id: string; name: string }[] }) {
  const [campaign, setCampaign] = useState("");
  const [user, setUser] = useState("");
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const campName = (id: string | null) => campaigns.find((c) => c.id === id)?.name;

  const load = useCallback(() => {
    setError(null);
    fetchPage(campaign, user).then(
      (r) => {
        setRows(r);
        setMore(r.length >= 200);
      },
      (e: Error) => setError(e.message),
    );
  }, [campaign, user]);
  useEffect(load, [load]);

  const older = () => {
    const last = rows?.at(-1);
    if (!last) return;
    fetchPage(campaign, user, last.id).then(
      (r) => {
        setRows((cur) => [...(cur ?? []), ...r]);
        setMore(r.length >= 200);
      },
      (e: Error) => setError(e.message),
    );
  };

  return (
    <Card
      title="Activity"
      tour="activity"
      right={
        <Btn variant="ghost" className="h-7" onClick={load}>
          Refresh
        </Btn>
      }
    >
      <div className="flex flex-wrap gap-2 border-b border-line p-2">
        <select aria-label="Campaign" value={campaign} onChange={(e) => setCampaign(e.target.value)} className={`${fieldInput} flex-1`}>
          <option value="">All campaigns</option>
          {campaigns
            .filter((c) => !c.deleted)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        <select aria-label="Player" value={user} onChange={(e) => setUser(e.target.value)} className={`${fieldInput} flex-1`}>
          <option value="">Everyone</option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="divide-y divide-line">
        {error && <p className="px-3 py-2.5 text-[13px] text-danger">{error}</p>}
        {rows === null && !error && <p className="px-3 py-2.5 text-[13px] text-muted">Loading activity...</p>}
        {rows?.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {rows?.map((r) => (
          <div key={r.id} className="px-3 py-2">
            <div className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-[13px]">
                <b className="font-semibold">{r.userName}</b> <span className="text-muted">{r.action}:</span> {r.target}
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-faint">{when.format(r.ts)}</span>
            </div>
            {r.detail && <p className="text-[12px] text-muted">{r.detail}</p>}
            {!campaign && campName(r.campaignId) && <p className="text-[11px] text-faint">{campName(r.campaignId)}</p>}
          </div>
        ))}
      </div>
      {more && (
        <div className="flex justify-center border-t border-line p-2">
          <Btn variant="ghost" className="h-7" onClick={older}>
            Load more
          </Btn>
        </div>
      )}
    </Card>
  );
}
