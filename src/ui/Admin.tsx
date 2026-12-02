import { useEffect, useState, type ReactNode } from "react";
import { usePlayerList } from "./players";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveCharacters, saveCampaign, saveCharacter } from "../model/db";
import { scheduleSync } from "../model/sync";
import { loadAuth, useAuth } from "../model/auth";
import type { Campaign, Character } from "../model/types";
import { Badge, Btn, Card } from "./kit";
import { href } from "./route";
import { useToast } from "./toast";
import { SpellEffects } from "./SpellEffects";

interface Account {
  id: string;
  name: string;
  email: string | null;
  admin: boolean;
  created: number;
}

export function Admin() {
  const { user } = useAuth();
  const toast = useToast();
  const { list: accounts, reload } = usePlayerList<Account>("/api/admin/users");
  const characters = useLiveQuery(() => liveCharacters(), []) ?? [];
  const campaigns = useLiveQuery(() => db.campaigns.toArray(), []) ?? [];
  const live = campaigns.filter((c) => !c.deleted);

  if (!user?.admin) {
    return (
      <Page>
        <p className="text-[13px] text-muted">Only admins can open this page.</p>
      </Page>
    );
  }

  const update = async (id: string, patch: { name?: string; admin?: boolean }) => {
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast({ text: body.error ?? "Could not save that change." });
    else toast({ text: patch.name ? `Renamed to ${patch.name}` : patch.admin ? "Made admin" : "Removed admin" });
    await reload();
    if (id === user.id) await loadAuth();
  };

  const players = accounts ?? [];
  const nameOf = (id?: string) => players.find((p) => p.id === id)?.name;

  return (
    <Page>
      <a href={href.home} className="text-[12px] text-muted hover:text-fg">
        Home
      </a>
      <h1 className="text-xl font-semibold tracking-tight">Admin</h1>

      <Card title="Players" right={<span className="text-[11px] text-faint">Emails are visible to admins only</span>}>
        <div className="divide-y divide-line">
          {accounts === null && <p className="px-3 py-2.5 text-[13px] text-muted">Loading players...</p>}
          {players.map((p) => (
            <PlayerRow
              key={p.id}
              p={p}
              self={p.id === user.id}
              onRename={(name) => update(p.id, { name })}
              onAdmin={(admin) => update(p.id, { admin })}
            />
          ))}
        </div>
      </Card>

      <Card title="Campaigns">
        <div className="divide-y divide-line">
          {live.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
          {live.map((c) => (
            <Row key={c.id} label={c.name} hint={`${c.members.length} in party`}>
              <PlayerSelect
                players={players}
                value={c.dm}
                empty="No DM"
                onChange={async (dm) => {
                  await saveCampaign({ ...c, dm } as Campaign);
                  scheduleSync();
                  toast({ text: dm ? `${nameOf(dm)} is now DM of ${c.name}` : `${c.name} has no DM` });
                }}
              />
              <DeleteButton
                name={c.name}
                onDelete={async () => {
                  await saveCampaign({ ...c, deleted: true });
                  scheduleSync();
                  toast({
                    text: `Deleted ${c.name}`,
                    undo: () => saveCampaign({ ...c, deleted: false }).then(() => scheduleSync()),
                  });
                }}
              />
            </Row>
          ))}
        </div>
      </Card>

      {live.map((c) => (
        <SpellEffects key={c.id} campaign={c} />
      ))}

      <Card title="Characters">
        <div className="divide-y divide-line">
          {characters.map((c) => (
            <Row key={c.id} label={c.name} hint={`${c.race} ${c.className} ${c.level}`}>
              <PlayerSelect
                players={players}
                value={c.owner}
                empty="No player"
                onChange={async (owner) => {
                  await saveCharacter({ ...c, owner, rev: (c.rev ?? 0) + 1 } as Character);
                  scheduleSync();
                  toast({ text: owner ? `${nameOf(owner)} now plays ${c.name}` : `${c.name} has no player` });
                }}
              />
              <DeleteButton
                name={c.name}
                onDelete={async () => {
                  await saveCharacter({ ...c, deleted: true, rev: (c.rev ?? 0) + 1 });
                  scheduleSync();
                  toast({ text: `Deleted ${c.name}` });
                }}
              />
            </Row>
          ))}
        </div>
      </Card>
    </Page>
  );
}

function PlayerRow({
  p,
  self,
  onRename,
  onAdmin,
}: {
  p: Account;
  self: boolean;
  onRename: (name: string) => void;
  onAdmin: (admin: boolean) => void;
}) {
  const [name, setName] = useState(p.name);
  useEffect(() => setName(p.name), [p.name]);
  const dirty = name.trim() && name.trim() !== p.name;
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && dirty && onRename(name.trim())}
          aria-label="Display name"
          className="h-8 min-w-0 flex-1 border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent"
        />
        {dirty && (
          <Btn variant="accent" className="h-8" onClick={() => onRename(name.trim())}>
            Save
          </Btn>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span className="truncate text-[12px] text-faint">{p.email ?? "no email"}</span>
        {self && <Badge>You</Badge>}
        <label className="flex items-center gap-1 text-[12px] text-muted">
          <input type="checkbox" checked={p.admin} onChange={(e) => onAdmin(e.target.checked)} />
          Admin
        </label>
      </div>
    </div>
  );
}

function PlayerSelect({
  players,
  value,
  empty,
  onChange,
}: {
  players: Account[];
  value?: string;
  empty: string;
  onChange: (id: string | undefined) => void;
}) {
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || undefined)}
      className="h-8 w-36 border border-line bg-bg px-1 text-[12px] outline-none"
    >
      <option value="">{empty}</option>
      {value && !players.some((p) => p.id === value) && <option value={value}>Loading player...</option>}
      {players.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

function Row({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium">{label}</div>
        <div className="truncate text-[11px] text-faint">{hint}</div>
      </div>
      {children}
    </div>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">{children}</div>;
}

function DeleteButton({ name, onDelete }: { name: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) {
    return (
      <Btn variant="ghost" className="h-8 text-danger" onClick={() => setSure(true)}>
        Delete
      </Btn>
    );
  }
  return (
    <span className="flex items-center gap-1">
      <Btn variant="danger" className="h-8" onClick={onDelete} title={`Delete ${name} for everyone`}>
        Delete {name}?
      </Btn>
      <Btn variant="ghost" className="h-8" onClick={() => setSure(false)}>
        Keep
      </Btn>
    </span>
  );
}
