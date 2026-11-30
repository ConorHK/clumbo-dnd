import { useMemo, useRef, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveCharacters, liveEvents, push, saveCampaign, saveCharacter, saveLibraryItem, uid, undo } from "../model/db";
import { scheduleSync } from "../model/sync";
import { derive, describe, type SheetState } from "../model/reduce";
import { deriveParty } from "../model/party";
import { armorClass, itemTags, searchCatalog, type CatalogMatch } from "../model/items";
import type { Campaign, Character, Ev, Item, ItemTemplate, LibraryItem, SpellEffect } from "../model/types";
import { Badge, Btn, Card, Confirm, Sheet, Switch, chipBtn } from "./kit";
import { useToast } from "./toast";
import { href } from "./route";
import { EffectsBar } from "./Effects";
import { Gold, ItemEditor, ItemInfo, ItemName, Pill, usePackItems } from "./Inventory";
import { SheetProvider } from "./roller";
import { authStore, useAuth } from "../model/auth";
import { inCampaign, isDm } from "../model/perm";
import { ImportButton } from "./Import";
import { Expansions } from "./Expansions";
import { CharacterFace } from "./Avatar";
import { usePlayers, type Player } from "./players";
import { EncountersCard } from "./Encounter";
import { PartyLookup } from "./PartyLookup";
import { effectsOf, playEffect, soundPath } from "./celebrate";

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
          {campaign.deleted ? `${campaign.name} was deleted.` : `You are not in ${campaign.name}. Ask its DM to give you a character.`}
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
      <PartyCard campaign={campaign} dm={dm} characters={characters} nameOf={nameOf} players={players} />
      <GroupInventory campaign={campaign} />
    </Page>
  );
}

function PartyCard({ campaign, dm, characters, nameOf, players }: {
  campaign: Campaign;
  dm: boolean;
  characters: Character[];
  nameOf: (id?: string) => string | undefined;
  players: Player[];
}) {
  const { user } = useAuth();
  const outside = characters.filter((c) => !campaign.members.includes(c.id));
  const setMembers = (members: string[]) => saveCampaign({ ...campaign, members }).then(() => scheduleSync());
  const player = (owner?: string) =>
    owner === user?.id ? "Yours" : nameOf(owner) ? `Played by ${nameOf(owner)}` : owner ? "Played by someone" : "No player yet";
  const ownerOf = (id: string) => characters.find((c) => c.id === id)?.owner;
  const ordered = [...campaign.members].sort((a, b) => Number(ownerOf(b) === user?.id) - Number(ownerOf(a) === user?.id));
  return (
    <Card
      title="Characters"
      tour="members"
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
        {ordered.map((m) => (
          <MemberRow
            key={m}
            id={m}
            player={player}
            players={dm ? players : undefined}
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

function MemberRow({ id, player, players, onRemove }: {
  id: string;
  player: (owner?: string) => string;
  players?: Player[];
  onRemove?: () => void;
}) {
  const m = useMember(id);
  const toast = useToast();
  const me = useAuth().user?.id;
  if (!m) return null;
  const { c, s } = m;
  const mine = !!me && c.owner === me;
  const hand = async (owner: string) => {
    if (!owner || owner === c.owner) return;
    const before = c.owner;
    await saveCharacter({ ...c, owner, rev: (c.rev ?? 0) + 1 });
    scheduleSync();
    toast({
      text: `${players?.find((p) => p.id === owner)?.name ?? "Someone"} now plays ${c.name}`,
      undo: before ? () => saveCharacter({ ...c, owner: before, rev: (c.rev ?? 0) + 2 }).then(() => scheduleSync()) : undefined,
    });
  };
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <a href={href.sheet(c.id)} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="relative flex size-10 shrink-0 overflow-hidden rounded-full bg-raised">
          <CharacterFace c={c} s={s} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[14px] font-medium">{c.name}</span>
            {mine && <Badge tone="accent">Yours</Badge>}
          </span>
          <span className="block truncate text-[12px] text-muted">
            {c.race} {c.className} {c.level}
            {!players && !mine && ` / ${player(c.owner)}`}
          </span>
          <span className="mt-1 block">
            <HpBar s={s} c={c} />
          </span>
        </span>
      </a>
      {players && (
        <select
          value={c.owner ?? ""}
          onChange={(e) => hand(e.target.value)}
          aria-label={`Who plays ${c.name}`}
          className="h-8 w-24 shrink-0 border border-line bg-bg px-1 text-[12px] outline-none focus:border-accent sm:w-28"
        >
          {!c.owner && <option value="">No player</option>}
          {c.owner && !players.some((p) => p.id === c.owner) && <option value={c.owner}>Loading...</option>}
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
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
  const [openRow, setOpenRow] = useState<string | null>(null);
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
          <div key={i.id} className="px-3 py-2">
          <div className="flex items-center gap-2">
            <button type="button" aria-expanded={openRow === i.id} onClick={() => setOpenRow(openRow === i.id ? null : i.id)} className="min-w-0 flex-1 text-left">
              <ItemName i={i} />
              {itemTags(i).length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {itemTags(i).map((t) => (
                    <Pill key={t.text} tag={t} />
                  ))}
                </div>
              )}
              {openRow !== i.id && i.description && <div className="mt-0.5 truncate text-[11px] text-faint">{i.description}</div>}
              {openRow !== i.id && i.notes && <div className="mt-0.5 truncate text-[11px] text-faint">{i.notes}</div>}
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
          {openRow === i.id && <ItemInfo i={i} onEdit={() => setEditing(i)} />}
          </div>
        ))}
      </div>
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
  const pack = usePackItems(undefined, campaignId);
  const matches: CatalogMatch[] = searchCatalog(name, mine, pack.items);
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
  const [tab, setTab] = useState<"play" | "settings">("play");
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
      <div className="flex border-b border-line">
        {(["play", "settings"] as const).map((t) => (
          <button
            key={t}
            type="button"
            data-tour={`tab-${t}`}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-medium ${tab === t ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
          >
            {t === "play" ? "Running the game" : "Campaign settings"}
          </button>
        ))}
      </div>
      {tab === "play" ? (
        <>
          {campaign.members.length > 0 && <PartyLookup campaign={campaign} />}
          {campaign.members.length === 0 ? (
            <Card>
              <p className="px-3 py-2.5 text-[13px] text-muted">Add characters to the party on the campaign page first.</p>
            </Card>
          ) : (
            <DmParty campaign={campaign} />
          )}
          <EncountersCard campaign={campaign} />
          <CampaignItems campaign={campaign} />
          <GroupInventory campaign={campaign} />
        </>
      ) : (
        <CampaignSettings campaign={campaign} />
      )}
    </Page>
  );
}

function CampaignSettings({ campaign }: { campaign: Campaign }) {
  const { user } = useAuth();
  const characters = useLiveQuery(() => liveCharacters(), []) ?? [];
  const { list: players, nameOf } = usePlayers();
  const [name, setName] = useState(campaign.name);
  const toast = useToast();
  const rename = async () => {
    const n = name.trim();
    if (!n || n === campaign.name) return;
    await saveCampaign({ ...campaign, name: n });
    scheduleSync();
    toast({ text: `Renamed to ${n}` });
  };
  return (
    <>
      <Card title="Campaign name">
        <div className="flex gap-2 p-2">
          <input
            aria-label="Campaign name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && rename()}
            className="h-8 min-w-0 flex-1 border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent"
          />
          <Btn variant="accent" disabled={!name.trim() || name.trim() === campaign.name} onClick={rename}>
            Save
          </Btn>
        </div>
      </Card>
      <PartyCard campaign={campaign} dm characters={characters} nameOf={nameOf} players={players} />
      {user?.admin && <SpellEffects campaign={campaign} />}
      <Expansions campaign={campaign} />
    </>
  );
}

function SpellEffects({ campaign }: { campaign: Campaign }) {
  const effects = effectsOf(campaign);
  const party = useLiveQuery(() => db.characters.bulkGet(campaign.members), [campaign.members]) ?? [];
  const known = [...new Set(party.flatMap((c) => (c && !c.deleted ? c.spells.map((sp) => sp.name) : [])))].sort();
  const save = (next: SpellEffect[]) => saveCampaign({ ...campaign, effects: next }).then(() => scheduleSync());
  const change = (id: string, patch: Partial<SpellEffect>) => save(effects.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  return (
    <Card
      title="Spell effects"
      tour="effects"
      right={
        <Btn variant="ghost" className="h-7 text-accent" onClick={() => save([...effects, { id: uid(), spells: [], confetti: true }])}>
          New effect
        </Btn>
      }
    >
      <p className="border-b border-line px-3 py-2 text-[12px] text-muted">
        When a player casts one of the chosen spells, their screen bursts with confetti, plays a sound, or both.
      </p>
      <div className="divide-y divide-line">
        {effects.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {effects.map((e) => (
          <EffectRow
            key={e.id}
            campaign={campaign}
            e={e}
            known={known}
            onChange={(patch) => change(e.id, patch)}
            onRemove={async () => {
              if (e.soundAt) await fetch(soundPath(campaign, e), { method: "DELETE" });
              save(effects.filter((x) => x.id !== e.id));
            }}
          />
        ))}
      </div>
    </Card>
  );
}

function EffectRow({ campaign, e, known, onChange, onRemove }: {
  campaign: Campaign;
  e: SpellEffect;
  known: string[];
  onChange: (patch: Partial<SpellEffect>) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const res = await fetch(soundPath(campaign, e), { method: "PUT", headers: { "content-type": file.type || "audio/mpeg" }, body: file });
      const body = await res.json().catch(() => ({ error: "Could not reach the server." }));
      if (!res.ok) toast({ text: "Upload failed", detail: body.error });
      else {
        onChange({ soundAt: Date.now() });
        toast({ text: "Sound saved" });
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const removeSound = async () => {
    await fetch(soundPath(campaign, e), { method: "DELETE" });
    onChange({ soundAt: undefined });
  };
  const choices = known.filter((n) => !e.spells.includes(n));
  return (
    <div className="flex flex-col gap-2 px-3 py-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-muted">When casting</span>
        {e.spells.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChange({ spells: e.spells.filter((x) => x !== s) })}
            title={`Remove ${s}`}
            className="border border-line bg-raised px-1.5 py-0.5 text-[12px] font-medium"
          >
            {s} x
          </button>
        ))}
        <select
          value=""
          onChange={(ev) => ev.target.value && onChange({ spells: [...e.spells, ev.target.value] })}
          className="h-7 border border-line bg-bg px-1 text-[12px] outline-none"
        >
          <option value="">Add a spell</option>
          {choices.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex cursor-pointer items-center gap-2 text-[13px]">
          <Switch on={e.confetti} label="Confetti" onChange={(on) => onChange({ confetti: on })} />
          Confetti
        </label>
        <input ref={input} type="file" accept="audio/*" className="hidden" onChange={(ev) => upload(ev.target.files?.[0])} />
        <Btn className="h-7" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading..." : e.soundAt ? "Replace sound" : "Add a sound"}
        </Btn>
        {e.soundAt && (
          <Btn variant="ghost" className="h-7" onClick={removeSound}>
            Remove sound
          </Btn>
        )}
        <Btn className="h-7" onClick={() => playEffect(campaign, e)}>
          Try it
        </Btn>
        <Btn variant="ghost" className="ml-auto h-7 text-danger" onClick={onRemove}>
          Delete
        </Btn>
      </div>
    </div>
  );
}

// The party as compact rows, the same shape as enemy rows in an encounter.
export function DmParty({ campaign }: { campaign: Campaign }) {
  return (
    <Card title="Party" tour="party">
      <div className="divide-y divide-line">
        {campaign.members.map((m) => (
          <DmMember key={m} id={m} campaignId={campaign.id} />
        ))}
      </div>
    </Card>
  );
}

function DmMember({ id, campaignId }: { id: string; campaignId: string }) {
  const m = useMember(id);
  const sendTo = useSendTo();
  const [amount, setAmount] = useState("");
  const [giving, setGiving] = useState(false);
  const [open, setOpen] = useState(false);
  if (!m) return null;
  const { c, s } = m;
  const send = (ev: Ev) => sendTo(c.id, ev, `${c.name}: ${describe(c, ev, s)}`);
  const n = Number(amount);
  const hp = (t: "damage" | "heal") => {
    if (!(n > 0)) return;
    send({ t, n });
    setAmount("");
  };
  const conditions = s.effects.map((e) => e.def.name);
  return (
    <SheetProvider value={s}>
      <div className={`px-3 py-2.5 ${open ? "bg-accent/5" : ""}`}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-[14px] font-medium">{c.name}</span>
            <span className="block truncate text-[12px] tabular-nums text-muted">
              {s.hp}/{c.maxHp} hit points{s.temp > 0 && ` +${s.temp} temp`} / Armor Class {armorClass(c, s.items).total}
              {conditions.length > 0 && ` / ${conditions.join(", ")}`}
            </span>
          </button>
          <input
            inputMode="numeric"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && hp("damage")}
            className="h-8 w-20 border border-line bg-bg px-2 text-[13px] tabular-nums outline-none focus:border-accent"
          />
          <Btn variant="danger" disabled={!(n > 0)} onClick={() => hp("damage")}>
            Damage
          </Btn>
          <Btn variant="ok" disabled={!(n > 0)} onClick={() => hp("heal")} className="hidden sm:inline-flex">
            Heal
          </Btn>
        </div>
        <div className="mt-1.5">
          <HpBar s={s} c={c} />
        </div>
        {open && (
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <a href={href.sheet(c.id)} className="inline-flex h-8 items-center border border-line bg-raised px-3 text-[13px] font-medium hover:border-faint">
                Open sheet
              </a>
              <Btn onClick={() => setGiving(true)}>Give item</Btn>
              <Btn variant="ok" disabled={!(n > 0)} onClick={() => hp("heal")} className="sm:hidden">
                Heal
              </Btn>
            </div>
            <EffectsBar s={s} send={send} />
          </div>
        )}
      </div>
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
  const me = useAuth().user?.id;
  const create = async () => {
    const n = name.trim();
    if (!n) return;
    const id = uid();
    await saveCampaign({ id, name: n, members: [], updatedAt: Date.now(), dm: authStore.get().user?.id });
    scheduleSync();
    location.hash = href.campaign(id);
  };
  return (
    <Card title="Your campaigns" tour="campaigns">
      <div className="divide-y divide-line">
        {campaigns.length === 0 && (
          <p className="px-3 py-3 text-[13px] text-muted">You are not in a campaign yet. Ask your DM to add you.</p>
        )}
        {campaigns.map((c) => {
          const party = c.members.map((m) => characters.find((ch) => ch.id === m)).filter((ch): ch is Character => !!ch);
          return (
            <div key={c.id} className="px-3 py-3">
              <a href={me && c.dm === me ? href.dm(c.id) : href.campaign(c.id)} className="group block">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-[15px] font-medium group-hover:text-accent">{c.name}</span>
                  <span className="shrink-0 text-[12px] text-muted">
                    {party.length} {party.length === 1 ? "character" : "characters"}
                  </span>
                </span>
                <span className="block text-[12px] text-muted">DM: {nameOf(c.dm) ?? (c.dm ? "Loading..." : "None yet")}</span>
              </a>
            </div>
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
