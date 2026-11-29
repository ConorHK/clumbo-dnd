import { useMemo, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveCharacters, liveEvents, push, saveCampaign, saveLibraryItem, uid, undo } from "../model/db";
import { scheduleSync } from "../model/sync";
import { derive, describe, type SheetState } from "../model/reduce";
import { deriveParty } from "../model/party";
import { armorClass, itemTags, searchCatalog, type CatalogMatch } from "../model/items";
import type { Campaign, Character, Ev, Item, ItemTemplate, LibraryItem } from "../model/types";
import { Badge, Btn, Card, Confirm, Sheet, chipBtn } from "./kit";
import { useToast } from "./toast";
import { href } from "./route";
import { EffectsBar } from "./Effects";
import { Gold, ItemDetail, ItemEditor, ItemName, Pill } from "./Inventory";
import { SheetProvider } from "./roller";
import { authStore, useAuth } from "../model/auth";
import { inCampaign, isDm } from "../model/perm";
import { ImportButton } from "./Import";
import { Expansions } from "./Expansions";
import { CharacterFace } from "./Avatar";
import { usePlayers, type Player } from "./players";
import { EncountersCard } from "./Encounter";
import { useEncounters } from "./encounters";

function useSendTo() {
  const toast = useToast();
  return (owner: string, ev: Ev, text: string) =>
    push(owner, ev).then((id) => {
      scheduleSync();
      toast({ text, undo: () => undo(id).then(() => scheduleSync()) });
    });
}

function useMember(id: string) {
  const found = useLiveQuery(() => db.characters.get(id), [id]);
  const c = found?.deleted ? undefined : found;
  const rows = useLiveQuery(() => liveEvents(id), [id]);
  const s = useMemo(() => (c && rows ? derive(c, rows.map((r) => r.ev)) : null), [c, rows]);
  return c && s ? { c, s } : null;
}

function useParty(campaignId: string) {
  const rows = useLiveQuery(() => liveEvents(campaignId), [campaignId]);
  return useMemo(() => deriveParty((rows ?? []).map((r) => r.ev)), [rows]);
}

export function useCampaign(id: string) {
  return useLiveQuery(() => db.campaigns.get(id).then((c) => c ?? null), [id]);
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">{children}</div>
  );
}

function HpBar({ s, c }: { s: SheetState; c: Character }) {
  const pct = Math.round((s.hp / c.maxHp) * 100);
  const tone = pct > 50 ? "bg-ok" : pct > 25 ? "bg-warn" : "bg-danger";
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-raised">
      <div className={`h-full ${tone} transition-all`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function CampaignPage({ id }: { id: string }) {
  const campaign = useCampaign(id);
  const { user } = useAuth();
  const characters = useLiveQuery(() => liveCharacters(), []) ?? [];
  const { list: players, nameOf } = usePlayers();
  if (campaign === undefined) return <Page>Loading campaign...</Page>;
  if (!campaign) return <Missing />;
  const dm = !!user && isDm(user, campaign);
  const member = !!user && inCampaign(user, campaign, characters);
  if (!member) {
    return (
      <Page>
        <a href={href.home} className="text-[12px] text-muted hover:text-fg">
          Home
        </a>
        <p className="text-[13px] text-muted">
          {campaign.deleted ? `${campaign.name} was deleted.` : `You are not in ${campaign.name}. Ask its DM to add you.`}
        </p>
      </Page>
    );
  }
  return (
    <Page>
      <a href={href.home} className="text-[12px] text-muted hover:text-fg">
        Home
      </a>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight">{campaign.name}</h1>
          <p className="text-[12px] text-muted">DM: {nameOf(campaign.dm) ?? (campaign.dm ? "Loading..." : "None yet")}</p>
        </div>
        {dm && (
          <a
            href={href.dm(campaign.id)}
            className="border border-line bg-raised px-3 py-1.5 text-[13px] font-medium hover:border-faint"
          >
            DM dashboard
          </a>
        )}
      </div>
      <RunningCard campaign={campaign} characters={characters} />
      <PartyCard campaign={campaign} dm={dm} characters={characters} nameOf={nameOf} />
      {dm && <PlayersCard campaign={campaign} players={players} />}
      <GroupInventory campaign={campaign} />
    </Page>
  );
}

function PlayersCard({ campaign, players }: { campaign: Campaign; players: Player[] }) {
  const assigned = campaign.players ?? [];
  const setPlayers = (next: string[]) => saveCampaign({ ...campaign, players: next }).then(() => scheduleSync());
  const outside = players.filter((p) => !assigned.includes(p.id) && p.id !== campaign.dm);
  return (
    <Card title="Players">
      <div className="divide-y divide-line">
        {assigned.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {assigned.map((id) => (
          <div key={id} className="flex items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-[13px]">{players.find((p) => p.id === id)?.name ?? "Loading..."}</span>
            <Btn variant="ghost" className="h-7 w-7 px-0 text-faint" title="Remove player" onClick={() => setPlayers(assigned.filter((x) => x !== id))}>
              x
            </Btn>
          </div>
        ))}
      </div>
      {outside.length > 0 && (
        <div className="border-t border-line p-2">
          <select
            value=""
            onChange={(e) => e.target.value && setPlayers([...assigned, e.target.value])}
            className="h-8 w-full border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent"
          >
            <option value="">Add a player</option>
            {outside.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </Card>
  );
}

function PartyCard({ campaign, dm, characters, nameOf }: {
  campaign: Campaign;
  dm: boolean;
  characters: Character[];
  nameOf: (id?: string) => string | undefined;
}) {
  const { user } = useAuth();
  const outside = characters.filter((c) => !campaign.members.includes(c.id));
  const setMembers = (members: string[]) => saveCampaign({ ...campaign, members }).then(() => scheduleSync());
  const player = (owner?: string) =>
    owner === user?.id ? "Yours" : nameOf(owner) ? `Played by ${nameOf(owner)}` : owner ? "Played by someone" : "No player yet";
  return (
    <Card
      title="Characters"
      right={
        <span className="flex gap-1.5">
          <a href={href.create(campaign.id)} className={chipBtn} title="Create a character">
            Create
          </a>
          <ImportButton campaignId={campaign.id} />
        </span>
      }
    >
      <div className="divide-y divide-line">
        {campaign.members.map((m) => (
          <MemberRow
            key={m}
            id={m}
            player={player}
            onRemove={dm ? () => setMembers(campaign.members.filter((x) => x !== m)) : undefined}
          />
        ))}
        {campaign.members.length === 0 && (
          <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>
        )}
      </div>
      {dm && outside.length > 0 && (
        <div className="border-t border-line p-2">
          <select
            value=""
            onChange={(e) => e.target.value && setMembers([...campaign.members, e.target.value])}
            className="h-8 w-full border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent"
          >
            <option value="">Add a character to the party</option>
            {outside.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.race} {c.className} {c.level}
              </option>
            ))}
          </select>
        </div>
      )}
    </Card>
  );
}

function MemberRow({ id, player, onRemove }: { id: string; player: (owner?: string) => string; onRemove?: () => void }) {
  const m = useMember(id);
  if (!m) return null;
  const { c, s } = m;
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <a href={href.sheet(c.id)} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="relative flex size-10 shrink-0 overflow-hidden rounded-full bg-raised">
          <CharacterFace c={c} s={s} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[14px] font-medium">{c.name}</span>
            <span className="shrink-0 text-[12px] tabular-nums text-muted">
              {s.hp}/{c.maxHp} hit points
            </span>
          </span>
          <span className="block truncate text-[12px] text-muted">
            {c.race} {c.className} {c.level} / {player(c.owner)}
          </span>
          <span className="mt-1 block">
            <HpBar s={s} c={c} />
          </span>
        </span>
      </a>
      {onRemove && (
        <Btn variant="ghost" className="h-7 w-7 px-0 text-faint" title={`Remove ${c.name} from party`} onClick={onRemove}>
          x
        </Btn>
      )}
    </div>
  );
}

function GroupInventory({ campaign }: { campaign: Campaign }) {
  const party = useParty(campaign.id);
  const sendTo = useSendTo();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [viewing, setViewing] = useState<Item | null>(null);
  const characters = (useLiveQuery(() => db.characters.bulkGet(campaign.members), [campaign.members]) ?? []).filter((c) => !c?.deleted);
  const members = characters.filter((c): c is Character => !!c);

  const give = (item: Item, to: Character) => {
    const one = item.qty > 1;
    sendTo(campaign.id, one ? { t: "itemQty", id: item.id, qty: item.qty - 1 } : { t: "itemRemove", id: item.id }, `Gave ${item.name} to ${to.name}`);
    push(to.id, { t: "itemAdd", item: { ...item, id: uid(), qty: 1, equipped: false } }).then(() => scheduleSync());
  };

  const changeGold = (delta: number) =>
    sendTo(campaign.id, { t: "gold", delta }, delta > 0 ? `Party gained ${delta} gp` : `Party spent ${-delta} gp`);

  return (
    <Card
      title="Group inventory"
      right={
        <span className="flex items-center gap-1">
          <Gold gold={party.gold} onChange={changeGold} />
          <Btn variant="ghost" className="h-7 text-accent" onClick={() => setAdding(true)}>
            Add item
          </Btn>
        </span>
      }
    >
      <div className="divide-y divide-line">
        {party.items.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {party.items.map((i) => (
          <div key={i.id} className="flex items-center gap-2 px-3 py-2">
            <button type="button" onClick={() => setViewing(i)} className="min-w-0 flex-1 text-left">
              <ItemName i={i} />
              {itemTags(i).length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {itemTags(i).map((t) => (
                    <Pill key={t.text} tag={t} />
                  ))}
                </div>
              )}
              {i.description && <div className="mt-0.5 truncate text-[11px] text-faint">{i.description}</div>}
              {i.notes && <div className="mt-0.5 truncate text-[11px] text-faint">{i.notes}</div>}
            </button>
            <span className="w-8 text-center text-[13px] tabular-nums">x{i.qty}</span>
            {members.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const to = members.find((m) => m.id === e.target.value);
                  if (to) give(i, to);
                }}
                className="h-8 w-24 border border-line bg-bg px-1 text-[12px] outline-none"
              >
                <option value="">Give to</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
            <Btn
              variant="ghost"
              className="h-7 w-7 px-0 text-faint"
              title="Remove"
              onClick={() => sendTo(campaign.id, { t: "itemRemove", id: i.id }, `Removed ${i.name}`)}
            >
              x
            </Btn>
          </div>
        ))}
      </div>
      {viewing && (
        <ItemDetail
          i={viewing}
          onClose={() => setViewing(null)}
          onEdit={() => {
            setEditing(viewing);
            setViewing(null);
          }}
        />
      )}
      {editing && (
        <ItemEditor
          item={editing}
          onClose={() => setEditing(null)}
          onSave={(item) => {
            sendTo(campaign.id, { t: "itemUpdate", item }, `Saved ${item.name}`);
            setEditing(null);
          }}
        />
      )}
      {adding && (
        <ItemPicker
          campaignId={campaign.id}
          title="Add to group inventory"
          onClose={() => setAdding(false)}
          onPick={(t) => sendTo(campaign.id, { t: "itemAdd", item: { ...t, id: uid(), qty: 1 } }, `Added ${t.name} to the group`)}
        />
      )}
    </Card>
  );
}

export function ItemPicker({ campaignId, title, onPick, onClose }: {
  campaignId: string;
  title: string;
  onPick: (t: ItemTemplate & { libraryId?: string }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const library = useLiveQuery(() => db.library.toArray(), []) ?? [];
  const mine = library.filter((l) => !l.campaignId || l.campaignId === campaignId);
  const matches: CatalogMatch[] = searchCatalog(name, mine);
  const pick = (m: CatalogMatch) => {
    onPick({ ...m.template, ...(m.libraryId && { libraryId: m.libraryId }) });
    setName("");
  };
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="flex gap-2">
        <input
          autoFocus
          placeholder="Item name, like Potion of Healing"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && name.trim() && pick(matches[0] ?? { template: { name: name.trim(), kind: "gear" } })}
          className="h-8 min-w-0 flex-1 border border-line bg-bg px-2 outline-none focus:border-accent"
        />
        <Btn variant="accent" disabled={!name.trim()} onClick={() => pick({ template: { name: name.trim(), kind: "gear" } })}>
          Add
        </Btn>
      </div>
      {matches.length > 0 && (
        <div className="mt-2 divide-y divide-line border border-line">
          {matches.map((m) => (
            <button
              key={`${m.libraryId ?? "srd"}-${m.template.name}`}
              type="button"
              onClick={() => pick(m)}
              className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-raised"
            >
              <span className="text-[13px] font-medium">{m.template.name}</span>
              {m.libraryId && <Badge tone="accent">Campaign</Badge>}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex justify-end">
        <Btn variant="accent" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Sheet>
  );
}

export function DmPage({ id }: { id: string }) {
  const campaign = useCampaign(id);
  const { user } = useAuth();
  if (campaign === undefined) return <Page>Loading campaign...</Page>;
  if (!campaign) return <Missing />;
  if (!user || !isDm(user, campaign)) {
    return (
      <Page>
        <a href={href.campaign(campaign.id)} className="text-[12px] text-muted hover:text-fg">
          {campaign.name}
        </a>
        <p className="text-[13px] text-muted">Only the DM of {campaign.name} can open the DM dashboard.</p>
      </Page>
    );
  }
  return (
    <Page>
      <a href={href.campaign(campaign.id)} className="text-[12px] text-muted hover:text-fg">
        {campaign.name}
      </a>
      <h1 className="text-xl font-semibold tracking-tight">DM dashboard</h1>
      {campaign.members.length === 0 && (
        <Card>
          <p className="px-3 py-2.5 text-[13px] text-muted">Add characters to the party on the campaign page first.</p>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {campaign.members.map((m) => (
          <DmMember key={m} id={m} campaignId={campaign.id} />
        ))}
      </div>
      <EncountersCard campaign={campaign} />
      <CampaignItems campaign={campaign} />
      <Expansions campaign={campaign} />
      <GroupInventory campaign={campaign} />
    </Page>
  );
}

function DmMember({ id, campaignId }: { id: string; campaignId: string }) {
  const m = useMember(id);
  const sendTo = useSendTo();
  const [amount, setAmount] = useState("");
  const [giving, setGiving] = useState(false);
  if (!m) return null;
  const { c, s } = m;
  const send = (ev: Ev) => sendTo(c.id, ev, `${c.name}: ${describe(c, ev, s)}`);
  const n = Number(amount);
  const hp = (t: "damage" | "heal") => {
    if (!(n > 0)) return;
    send({ t, n });
    setAmount("");
  };
  return (
    <SheetProvider value={s}>
      <Card
        title={
          <a href={href.sheet(c.id)} className="hover:text-fg">
            {c.name}
          </a>
        }
        right={
          <span className="text-[11px] text-faint">
            {c.className} {c.level} / AC {armorClass(c, s.items).total}
          </span>
        }
      >
        <div className="flex flex-col gap-3 p-3">
          <div>
            <div className="mb-1 flex items-baseline gap-1">
              <span className="text-2xl font-semibold tabular-nums">{s.hp}</span>
              <span className="text-[13px] text-faint">/ {c.maxHp} HP</span>
              {s.temp > 0 && <span className="ml-2 text-[12px] text-accent">+{s.temp} temp</span>}
            </div>
            <HpBar s={s} c={c} />
          </div>
          <div className="flex gap-2">
            <input
              inputMode="numeric"
              placeholder="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
              className="h-8 w-20 border border-line bg-bg px-2 tabular-nums outline-none focus:border-accent"
            />
            <Btn variant="danger" disabled={!(n > 0)} onClick={() => hp("damage")}>
              Damage
            </Btn>
            <Btn variant="ok" disabled={!(n > 0)} onClick={() => hp("heal")}>
              Heal
            </Btn>
            <Btn className="ml-auto" onClick={() => setGiving(true)}>
              Give item
            </Btn>
          </div>
          <EffectsBar s={s} send={send} />
        </div>
      </Card>
      {giving && (
        <ItemPicker
          campaignId={campaignId}
          title={`Give an item to ${c.name}`}
          onClose={() => setGiving(false)}
          onPick={(t) => send({ t: "itemAdd", item: { ...t, id: uid(), qty: 1 } })}
        />
      )}
    </SheetProvider>
  );
}

function CampaignItems({ campaign }: { campaign: Campaign }) {
  const items = useLiveQuery(() => db.library.filter((l) => l.campaignId === campaign.id && !l.deleted).toArray(), [campaign.id]) ?? [];
  const [editing, setEditing] = useState<LibraryItem | null>(null);
  const [deleting, setDeleting] = useState<LibraryItem | null>(null);
  const toast = useToast();
  return (
    <Card
      title="Campaign items"
      right={
        <Btn
          variant="ghost"
          className="h-7 text-accent"
          onClick={() => setEditing({ id: "", name: "", kind: "gear", updatedAt: 0, campaignId: campaign.id })}
        >
          New item
        </Btn>
      }
    >
      {items.length === 0 ? (
        <p className="px-3 py-2.5 text-[13px] text-muted">
          Empty
        </p>
      ) : (
        <div className="divide-y divide-line">
          {[...items]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((l) => (
              <div key={l.id} className="flex items-center gap-2 px-3 py-2 hover:bg-raised">
                <button type="button" onClick={() => setEditing(l)} className="min-w-0 flex-1 text-left">
                  <div className="text-[13px] font-medium">{l.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {itemTags(l).map((t) => (
                      <Pill key={t.text} tag={t} />
                    ))}
                  </div>
                </button>
                <Btn variant="ghost" className="h-7 px-2 text-[12px] text-danger" onClick={() => setDeleting(l)}>
                  Delete
                </Btn>
              </div>
            ))}
        </div>
      )}
      {deleting && (
        <Confirm
          title={`Delete ${deleting.name}?`}
          text="Players can no longer add it by name. Copies already in inventories stay."
          action="Delete item"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await saveLibraryItem({ ...deleting, deleted: true });
            scheduleSync();
            toast({
              text: `Deleted ${deleting.name}`,
              undo: () => saveLibraryItem({ ...deleting, deleted: false }).then(() => scheduleSync()),
            });
          }}
        />
      )}
      {editing && (
        <ItemEditor
          item={{ ...editing, qty: 1 }}
          heading={editing.id ? `Edit ${editing.name}` : "New campaign item"}
          saveLabel="Save to campaign"
          onClose={() => setEditing(null)}
          onSave={async (item) => {
            const { qty, equipped, libraryId, notes, ...template } = item;
            await saveLibraryItem({ ...template, id: item.id || uid(), updatedAt: Date.now(), campaignId: campaign.id });
            scheduleSync();
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

export function CampaignList({ campaigns, characters, nameOf }: {
  campaigns: Campaign[];
  characters: Character[];
  nameOf: (id?: string) => string | undefined;
}) {
  const [name, setName] = useState("");
  const create = async () => {
    const n = name.trim();
    if (!n) return;
    const id = uid();
    await saveCampaign({ id, name: n, members: [], players: [], updatedAt: Date.now(), dm: authStore.get().user?.id });
    scheduleSync();
    location.hash = href.campaign(id);
  };
  return (
    <Card title="Your campaigns">
      <div className="divide-y divide-line">
        {campaigns.length === 0 && (
          <p className="px-3 py-3 text-[13px] text-muted">You are not in a campaign yet. Ask your DM to add you.</p>
        )}
        {campaigns.map((c) => {
          const party = c.members.map((m) => characters.find((ch) => ch.id === m)).filter((ch): ch is Character => !!ch);
          return (
            <a key={c.id} href={href.campaign(c.id)} className="block px-3 py-3 hover:bg-raised">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[15px] font-medium">{c.name}</span>
                <span className="shrink-0 text-[12px] text-muted">
                  {party.length} {party.length === 1 ? "character" : "characters"}
                </span>
              </span>
              <span className="block text-[12px] text-muted">DM: {nameOf(c.dm) ?? (c.dm ? "Loading..." : "None yet")}</span>
              {party.length > 0 && (
                <span className="mt-1.5 flex flex-wrap gap-1">
                  {party.map((ch) => (
                    <span key={ch.id} className="bg-raised px-1.5 py-0.5 text-[11px] text-muted">
                      {ch.name} ({ch.className} {ch.level})
                    </span>
                  ))}
                </span>
              )}
            </a>
          );
        })}
      </div>
      <div className="flex gap-2 border-t border-line p-2">
        <input
          placeholder="New campaign name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && create()}
          className="h-8 min-w-0 flex-1 border border-line bg-bg px-2 outline-none focus:border-accent"
        />
        <Btn variant="accent" disabled={!name.trim()} onClick={create}>
          Start campaign
        </Btn>
      </div>
    </Card>
  );
}

function Missing() {
  return (
    <Page>
      <a href={href.home} className="text-[12px] text-muted hover:text-fg">
        Home
      </a>
      <p className="text-[13px] text-muted">This campaign is deleted or not shared with you.</p>
    </Page>
  );
}

// Players start their turn from their character sheet, so point them there.
function RunningCard({ campaign, characters }: { campaign: Campaign; characters: Character[] }) {
  const { user } = useAuth();
  const { list } = useEncounters(campaign.id);
  const running = (list?.encounters ?? []).filter((e) => !list?.dm || ("state" in e && e.state === "open"));
  const mine = characters.filter((c) => c.owner === user?.id && campaign.members.includes(c.id));
  if (!running.length || !mine.length) return null;
  return (
    <div className="flex flex-col gap-2 border border-accent/40 bg-accent/10 px-3 py-2.5">
      {running.map((e) => (
        <p key={e.id} className="text-[13px]">
          <b className="font-semibold">{e.name}</b> is running. Open it from your character sheet.
        </p>
      ))}
      <div className="flex flex-wrap gap-1.5">
        {mine.map((c) => (
          <a key={c.id} href={href.sheet(c.id)} className={chipBtn}>
            {c.name}
          </a>
        ))}
      </div>
    </div>
  );
}
