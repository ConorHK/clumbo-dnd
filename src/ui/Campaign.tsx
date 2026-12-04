import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveCharacters, bumpCharacter, saveCampaign, saveCharacter, saveLibraryItem, uid } from "../model/db";
import { scheduleSync } from "../model/sync";
import { itemTags } from "../model/items";
import type { Campaign, Character, LibraryItem } from "../model/types";
import { Badge, Btn, Card, Confirm, HpBar, Page, chipBtn } from "./kit";
import { useToast } from "./toast";
import { href } from "./route";
import { ItemEditor } from "./ItemEditor";
import { Pill } from "./itemKit";
import { useAuth } from "../model/auth";
import { inCampaign, isDm } from "../model/perm";
import { ImportButton } from "./Import";
import { Expansions } from "./Expansions";
import { CharacterFace } from "./Avatar";
import { usePlayers, type Player } from "./players";
import { EncountersCard } from "./Encounter";
import { MapsCard } from "./Maps";
import { PartyLookup } from "./PartyLookup";
import { DmParty } from "./DmParty";
import { GroupInventory } from "./GroupInventory";
import { useCampaign, useMember } from "./campaignData";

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
          <a href={href.dm(campaign.id)} className="border border-line bg-raised px-3 py-1.5 text-[13px] font-medium hover:border-faint">
            DM dashboard
          </a>
        )}
      </div>
      <PartyCard campaign={campaign} dm={dm} characters={characters} nameOf={nameOf} players={players} />
      <GroupInventory campaign={campaign} />
    </Page>
  );
}

function PartyCard({
  campaign,
  dm,
  characters,
  nameOf,
  players,
}: {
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
        {campaign.members.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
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

function MemberRow({ id, player, players, onRemove }: { id: string; player: (owner?: string) => string; players?: Player[]; onRemove?: () => void }) {
  const m = useMember(id);
  const toast = useToast();
  const me = useAuth().user?.id;
  if (!m) return null;
  const { c, s } = m;
  const mine = !!me && c.owner === me;
  const hand = async (owner: string) => {
    if (!owner || owner === c.owner) return;
    const before = c.owner;
    await bumpCharacter(c, { owner });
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
            <HpBar hp={s.hp} max={c.maxHp} />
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
          <MapsCard campaign={campaign} />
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
      <Expansions campaign={campaign} />
    </>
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
        <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>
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

export function CampaignList({
  campaigns,
  characters,
  nameOf,
}: {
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
    await saveCampaign({ id, name: n, members: [], updatedAt: Date.now(), dm: me });
    scheduleSync();
    location.hash = href.campaign(id);
  };
  return (
    <Card title="Your campaigns" tour="campaigns">
      <div className="divide-y divide-line">
        {campaigns.length === 0 && <p className="px-3 py-3 text-[13px] text-muted">You are not in a campaign yet. Ask your DM to add you.</p>}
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
