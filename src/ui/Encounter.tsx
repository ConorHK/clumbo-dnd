import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Campaign } from "../model/types";
import type { MonsterBlock, MonsterData } from "../model/content";
import { useMonsters } from "../model/content";
import { ABILITIES, mod, sign } from "../model/rules";
import { CATALOG } from "../model/effects";
import { uid } from "../model/db";
import { blankMonster, diceOnly, enemiesFrom, playerView, shownOf, statusOf, type Encounter, type Enemy, type Shown } from "../model/encounter";
import { useAuth } from "../model/auth";
import { isDm } from "../model/perm";
import { Badge, Btn, Card, Confirm, HpBar, Page, Sheet, Switch } from "./kit";
import { useRoll, useToast } from "./toast";
import { href } from "./route";
import { DmParty } from "./DmParty";
import { ItemPicker } from "./ItemPicker";
import { useCampaign } from "./campaignData";
import { PartyLookup } from "./PartyLookup";
import { ItemName } from "./Inventory";
import { EnemyCard, StatusBadge } from "./EnemyCard";
import { deleteEncounter, updateEncounter, useEncounters } from "./encounters";
import { HpEntry } from "./HpEntry";

const STATES = { draft: "Not started", open: "Running", done: "Ended" } as const;
const CONDITIONS = CATALOG.filter((d) => d.group === "condition").map((d) => d.name);

const crText = (cr: number) => (cr === 0.125 ? "1/8" : cr === 0.25 ? "1/4" : cr === 0.5 ? "1/2" : String(cr));
const input = "h-8 min-w-0 border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent";

export function EncountersCard({ campaign }: { campaign: Campaign }) {
  const { list } = useEncounters(campaign.id);
  const [name, setName] = useState("");
  const toast = useToast();
  const encounters = list?.dm ? [...list.encounters].sort((a, b) => b.updatedAt - a.updatedAt) : [];
  const create = async () => {
    const n = name.trim();
    if (!n) return;
    const id = uid();
    const e: Encounter = { id, campaignId: campaign.id, name: n, state: "draft", enemies: [], updatedAt: 0, marks: [] };
    try {
      await updateEncounter(e, (x) => x);
      location.hash = href.encounter(campaign.id, id);
    } catch (err) {
      toast({ text: "Could not create the encounter", detail: (err as Error).message });
    }
  };
  return (
    <Card title="Encounters" tour="encounters">
      <div className="divide-y divide-line">
        {list === null && <p className="px-3 py-2.5 text-[13px] text-muted">Loading encounters...</p>}
        {list && encounters.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {encounters.map((e) => (
          <a key={e.id} href={href.encounter(campaign.id, e.id)} className="flex items-center gap-2 px-3 py-2.5 hover:bg-raised">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{e.name}</span>
              <span className="block truncate text-[11px] text-faint">{e.enemies.map((x) => x.name).join(", ") || "No enemies yet"}</span>
            </span>
            <Badge tone={e.state === "open" ? "accent" : "muted"}>{STATES[e.state]}</Badge>
          </a>
        ))}
      </div>
      <div data-tour="new-encounter" className="flex gap-2 border-t border-line p-2">
        <input
          placeholder="New encounter name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && create()}
          className={`${input} flex-1`}
        />
        <Btn variant="accent" disabled={!name.trim()} onClick={create}>
          New encounter
        </Btn>
      </div>
    </Card>
  );
}

function useEditable(server: Encounter | undefined) {
  const [shown, setShown] = useState<Encounter | undefined>(server);
  const latest = useRef(server);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const toast = useToast();
  useEffect(() => {
    if (server && server.updatedAt > (latest.current?.updatedAt ?? -1)) {
      latest.current = server;
      setShown(server);
    }
  }, [server]);
  const save = (change: (e: Encounter) => Encounter) => {
    setShown((s) => (s ? change(s) : s));
    chain.current = chain.current.then(async () => {
      if (!latest.current) return;
      try {
        const saved = await updateEncounter(latest.current, change);
        latest.current = saved;
        setShown(saved);
      } catch (err) {
        toast({ text: "Could not save", detail: (err as Error).message });
        setShown(latest.current);
      }
    });
  };
  return { enc: shown, save };
}

export function EncounterPage({ campaignId, id }: { campaignId: string; id: string }) {
  const campaign = useCampaign(campaignId);
  const { user } = useAuth();
  const { list } = useEncounters(campaignId);
  const server = list?.dm ? list.encounters.find((e) => e.id === id) : undefined;
  const { enc, save } = useEditable(server);
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();

  if (campaign === undefined || list === null) return <Page>Loading encounter...</Page>;
  if (!campaign || !user || !isDm(user, campaign)) {
    return (
      <Page>
        <a href={href.home} className="text-[12px] text-muted hover:text-fg">
          Home
        </a>
        <p className="text-[13px] text-muted">Only the DM can open this encounter.</p>
      </Page>
    );
  }
  if (!enc) {
    return (
      <Page>
        <a href={href.dm(campaignId)} className="text-[12px] text-muted hover:text-fg">
          DM dashboard
        </a>
        <p className="text-[13px] text-muted">This encounter was deleted.</p>
      </Page>
    );
  }

  const setEnemy = (eid: string, change: (x: Enemy) => Enemy) =>
    save((e) => ({ ...e, enemies: e.enemies.map((x) => (x.id === eid ? change(x) : x)) }));
  const setState = (state: Encounter["state"], text: string) => {
    save((e) => ({ ...e, state }));
    toast({ text });
  };

  return (
    <Page>
      <a href={href.dm(campaignId)} className="text-[12px] text-muted hover:text-fg">
        DM dashboard
      </a>
      <div className="flex flex-wrap items-center gap-2">
        <input
          key={enc.name}
          defaultValue={enc.name}
          aria-label="Encounter name"
          onBlur={(ev) => ev.target.value.trim() && ev.target.value !== enc.name && save((e) => ({ ...e, name: ev.target.value.trim() }))}
          className="min-w-0 flex-1 border-b border-transparent bg-transparent text-xl font-semibold tracking-tight outline-none focus:border-accent"
        />
        <Badge tone={enc.state === "open" ? "accent" : "muted"}>{STATES[enc.state]}</Badge>
      </div>
      <div data-tour="enc-controls" className="flex flex-wrap gap-2">
        {enc.state === "draft" && (
          <Btn variant="accent" onClick={() => setState("open", "Players can open the encounter now")}>
            Start encounter
          </Btn>
        )}
        {enc.state === "open" && (
          <Btn variant="accent" onClick={() => setState("done", "Encounter ended")}>
            End encounter
          </Btn>
        )}
        {enc.state === "done" && <Btn onClick={() => setState("open", "Encounter running again")}>Run again</Btn>}
        <Btn onClick={() => setPreview(true)}>Player view</Btn>
        <Btn variant="ghost" className="ml-auto text-danger" onClick={() => setDeleting(true)}>
          Delete
        </Btn>
      </div>
      {enc.state === "draft" && <p className="text-[12px] text-muted">Players see this encounter after you start it.</p>}
      {campaign.members.length > 0 && <PartyLookup campaign={campaign} />}

      <Card
        title="Enemies"
        tour="enemies"
        right={
          <Btn variant="ghost" className="h-7 text-accent" onClick={() => setAdding(true)}>
            Add enemies
          </Btn>
        }
      >
        <div className="divide-y divide-line">
          {enc.enemies.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
          {enc.enemies.map((x) => (
            <EnemyRow
              key={x.id}
              e={x}
              campaignId={campaignId}
              onChange={(change) => setEnemy(x.id, change)}
              onCopy={() =>
                save((e) => {
                  const [copy] = enemiesFrom(
                    x.stats,
                    1,
                    e.enemies.map((y) => y.name),
                  );
                  return {
                    ...e,
                    enemies: [...e.enemies, { ...x, id: copy!.id, name: copy!.name, hp: x.stats.hp, conditions: [], loot: [], gold: 0 }],
                  };
                })
              }
              onRemove={() => save((e) => ({ ...e, enemies: e.enemies.filter((y) => y.id !== x.id) }))}
            />
          ))}
        </div>
      </Card>

      <Card title="Players see" tour="players-see">
        <div className="divide-y divide-line">
          {SHOWN.map((s) => (
            <ShowRow
              key={s.key}
              label={s.label}
              hint={s.hint}
              on={shownOf(enc)[s.key]}
              onChange={(on) => save((e) => ({ ...e, shown: { ...shownOf(e), [s.key]: on } }))}
            />
          ))}
        </div>
      </Card>

      {campaign.members.length > 0 && <DmParty campaign={campaign} />}

      {adding && (
        <MonsterPicker
          campaign={campaign}
          onClose={() => setAdding(false)}
          onAdd={(m, count) => {
            save((e) => ({
              ...e,
              enemies: [
                ...e.enemies,
                ...enemiesFrom(
                  m,
                  count,
                  e.enemies.map((x) => x.name),
                ),
              ],
            }));
            toast({ text: count === 1 ? `Added ${m.name || "an enemy"}` : `Added ${m.name} x${count}` });
          }}
        />
      )}
      {preview && (
        <Sheet open wide onClose={() => setPreview(false)} title={`What players see in ${enc.name}`}>
          <div className="divide-y divide-line border border-line">
            {enc.enemies.every((x) => x.hidden) && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
            {playerView(enc, []).enemies.map((v) => (
              <EnemyCard key={v.id} e={v} />
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <Btn variant="accent" onClick={() => setPreview(false)}>
              Close
            </Btn>
          </div>
        </Sheet>
      )}
      {deleting && (
        <Confirm
          title={`Delete ${enc.name}?`}
          text="This removes its enemies and loot."
          action="Delete encounter"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteEncounter(enc.id);
            location.hash = href.dm(campaignId);
          }}
        />
      )}
    </Page>
  );
}

const SHOWN: { key: keyof Shown; label: string; hint: string }[] = [
  { key: "status", label: "Enemy health", hint: "Healthy, Bloodied or Near death" },
  { key: "type", label: "Enemy size and type", hint: "Like Small fey" },
  { key: "weaknesses", label: "Enemy weaknesses", hint: "Resistances, immunities and vulnerabilities" },
];

function EnemyRow({
  e,
  campaignId,
  onChange,
  onCopy,
  onRemove,
}: {
  e: Enemy;
  campaignId: string;
  onChange: (change: (x: Enemy) => Enemy) => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [looting, setLooting] = useState(false);
  const toast = useToast();
  const max = e.stats.hp;
  const status = statusOf(e.hp, max);

  const hit = (sign: 1 | -1, n: number) => {
    const before = e.hp;
    const after = Math.max(0, Math.min(max, e.hp - sign * n));
    onChange((x) => ({ ...x, hp: after }));
    toast({
      text: sign > 0 ? `${e.name} took ${n} damage` : `${e.name} healed ${n}`,
      detail: after === 0 ? "Defeated. Players can loot it now." : `${after}/${max} hit points`,
      undo: () => onChange((x) => ({ ...x, hp: before })),
    });
  };

  return (
    <div data-tour="enemy" className={`px-3 py-2.5 ${open ? "bg-accent/5" : ""}`}>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-medium">{e.name}</span>
            <StatusBadge status={status} />
            {e.hidden && <Badge>Hidden</Badge>}
          </span>
          <span className="block text-[12px] tabular-nums text-muted">
            {e.hp}/{max} hit points / Armor Class {e.stats.ac}
            {e.conditions.length > 0 && ` / ${e.conditions.join(", ")}`}
          </span>
        </button>
        <HpEntry onApply={(kind, n) => hit(kind === "damage" ? 1 : -1, n)} />
      </div>
      <div className="mt-1.5">
        <HpBar hp={e.hp} max={max} />
      </div>

      {open && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => setEditing(true)}>Edit</Btn>
            <Btn onClick={onCopy}>Add another</Btn>
            <Btn variant="ghost" className="ml-auto text-danger" onClick={onRemove}>
              Remove
            </Btn>
          </div>

          <section className="border border-line bg-panel">
            <h4 className="border-b border-line px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">Players see</h4>
            <div className="divide-y divide-line">
              <ShowRow
                label="This enemy"
                hint="Turn off to hide it until it appears"
                on={!e.hidden}
                onChange={(on) => onChange((x) => ({ ...x, hidden: !on }))}
              />
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-1">
            {e.conditions.map((cnd) => (
              <button
                key={cnd}
                type="button"
                onClick={() => onChange((x) => ({ ...x, conditions: x.conditions.filter((y) => y !== cnd) }))}
                className="bg-warn/15 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-warn"
                title={`Remove ${cnd}`}
              >
                {cnd} x
              </button>
            ))}
            <select
              value=""
              onChange={(ev) => ev.target.value && onChange((x) => ({ ...x, conditions: [...x.conditions, ev.target.value] }))}
              className="h-7 border border-line bg-bg px-1 text-[12px] outline-none"
            >
              <option value="">Add condition</option>
              {CONDITIONS.filter((cnd) => !e.conditions.includes(cnd)).map((cnd) => (
                <option key={cnd}>{cnd}</option>
              ))}
            </select>
          </div>

          <section className="border border-line bg-panel">
            <header className="flex items-center justify-between border-b border-line px-2.5 py-1">
              <h4 className="text-[11px] font-medium uppercase tracking-wider text-muted">Loot</h4>
              <Btn variant="ghost" className="h-7 text-accent" onClick={() => setLooting(true)}>
                Add item
              </Btn>
            </header>
            <div className="divide-y divide-line">
              {e.loot.map((i) => (
                <div key={i.id} className="flex items-center gap-2 px-2.5 py-1.5">
                  <span className="min-w-0 flex-1">
                    <ItemName i={i} />
                  </span>
                  <Btn
                    variant="ghost"
                    className="h-7 w-7 px-0 text-faint"
                    title={`Remove ${i.name}`}
                    onClick={() => onChange((x) => ({ ...x, loot: x.loot.filter((y) => y.id !== i.id) }))}
                  >
                    x
                  </Btn>
                </div>
              ))}
              <label className="flex items-center gap-2 px-2.5 py-1.5 text-[13px]">
                <span className="flex-1 text-muted">Gold pieces</span>
                <input
                  key={e.gold}
                  inputMode="numeric"
                  defaultValue={e.gold || ""}
                  placeholder="0"
                  onBlur={(ev) => {
                    const g = Number(ev.target.value.replace(/\D/g, "")) || 0;
                    if (g !== e.gold) onChange((x) => ({ ...x, gold: g }));
                  }}
                  className={`${input} w-20 tabular-nums`}
                />
              </label>
            </div>
          </section>
          {e.loot.length > 0 && <p className="-mt-2 text-[11px] text-faint">Players can take loot once the enemy is defeated.</p>}

          {e.notes && <p className="whitespace-pre-line border-l-2 border-line pl-2 text-[12px] text-muted">{e.notes}</p>}
          <StatBlock name={e.name} m={e.stats} />
        </div>
      )}
      {editing && <EnemyEditor e={e} onClose={() => setEditing(false)} onSave={(next) => onChange(() => next)} />}
      {looting && (
        <ItemPicker
          campaignId={campaignId}
          title={`Loot on ${e.name}`}
          onClose={() => setLooting(false)}
          onPick={(t) => onChange((x) => ({ ...x, loot: [...x.loot, { ...t, id: uid(), qty: 1 }] }))}
        />
      )}
    </div>
  );
}

function ShowRow({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 px-2.5 py-1.5">
      <span className="min-w-0 flex-1">
        <span className="block text-[13px]">{label}</span>
        <span className="block text-[11px] text-faint">{hint}</span>
      </span>
      <Switch on={on} label={label} onChange={onChange} />
    </div>
  );
}

const TO_HIT = /Attack Roll: ([+-]\d+)/;
const DICE = /\((\d+d\d+(?: ?[+-] ?\d+)?)\)/g;

function BlockRow({ who, b }: { who: string; b: MonsterBlock }) {
  const roll = useRoll();
  const hit = b.text.match(TO_HIT)?.[1];
  const dice = [...b.text.matchAll(DICE)].map((m) => m[1]!.replace(/ /g, ""));
  return (
    <div className="py-1">
      <p className="text-[12px]">
        <span className="font-semibold">{b.name}. </span>
        <span className="text-muted">{diceOnly(b.text)}</span>
      </p>
      {(hit || dice.length > 0) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {hit && (
            <Btn className="h-7 tabular-nums" onClick={() => roll(`${who}: ${b.name} to hit`, `1d20${hit}`)}>
              To hit {hit}
            </Btn>
          )}
          {[...new Set(dice)].map((d) => (
            <Btn key={d} className="h-7 tabular-nums" onClick={() => roll(`${who}: ${b.name} damage`, d)}>
              {d}
            </Btn>
          ))}
        </div>
      )}
    </div>
  );
}

function StatBlock({ name, m }: { name: string; m: MonsterData }) {
  const roll = useRoll();
  const lines = [
    ["Speed", m.speed],
    ["Saving throws", m.saves],
    ["Skills", m.skills],
    ["Takes extra damage from", m.vulnerable.join(", ")],
    ["Takes half damage from", m.resist.join(", ")],
    ["Takes no damage from", m.immune.join(", ")],
    ["Can't be", m.conditionImmune.join(", ")],
    ["Senses", m.senses],
    ["Languages", m.languages],
  ].filter(([, v]) => v);
  const groups: [string, MonsterBlock[] | undefined][] = [
    ["Traits", m.traits],
    ["Actions", m.actions],
    ["Bonus actions", m.bonusActions],
    ["Reactions", m.reactions],
    ["Legendary actions", m.legendary],
  ];
  return (
    <section className="flex flex-col gap-2 border border-line bg-panel p-2.5">
      <p className="text-[12px] capitalize text-muted">
        {m.size} {m.type}
        {m.alignment && `, ${m.alignment}`} / Challenge {crText(m.cr)}
        {m.xp ? ` (${m.xp} XP)` : ""}
      </p>
      <div className="grid grid-cols-6 gap-1 text-center">
        {ABILITIES.map(({ id: a }) => (
          <button
            key={a}
            type="button"
            onClick={() => roll(`${name}: ${a.toUpperCase()} check`, `1d20${sign(mod(m.abilities[a]))}`)}
            className="border border-line py-1 hover:border-faint"
          >
            <span className="block text-[10px] uppercase text-faint">{a}</span>
            <span className="block text-[13px] tabular-nums">{m.abilities[a]}</span>
            <span className="block text-[11px] tabular-nums text-muted">{sign(mod(m.abilities[a]))}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-0.5">
        {lines.map(([k, v]) => (
          <p key={k} className="text-[12px]">
            <span className="font-semibold">{k}: </span>
            <span className="text-muted">{v}</span>
          </p>
        ))}
      </div>
      {groups
        .filter(([, bs]) => bs?.length)
        .map(([title, bs]) => (
          <div key={title}>
            <h5 className="border-b border-line text-[11px] font-medium uppercase tracking-wider text-muted">{title}</h5>
            {bs!.map((b, i) => (
              <BlockRow key={`${b.name}-${i}`} who={name} b={b} />
            ))}
          </div>
        ))}
    </section>
  );
}

function MonsterPicker({ campaign, onAdd, onClose }: { campaign: Campaign; onAdd: (m: MonsterData, count: number) => void; onClose: () => void }) {
  const monsters = useMonsters(campaign.packs);
  const [q, setQ] = useState("");
  const [count, setCount] = useState("1");
  const n = Math.max(1, Math.min(20, Number(count) || 1));
  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (monsters ?? []).filter((m) => words.every((w) => `${m.name} ${m.type}`.toLowerCase().includes(w))).slice(0, 40);
  }, [monsters, q]);
  return (
    <Sheet open wide onClose={onClose} title="Add enemies">
      <div data-tour="monster-search" className="flex gap-2">
        <input autoFocus placeholder="Search, like goblin or undead" value={q} onChange={(e) => setQ(e.target.value)} className={`${input} flex-1`} />
        <label className="flex items-center gap-1.5 text-[12px] text-muted">
          How many
          <input
            inputMode="numeric"
            value={count}
            onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))}
            className={`${input} w-12 tabular-nums`}
          />
        </label>
      </div>
      <div data-tour="monster-list" className="mt-2 max-h-[55vh] divide-y divide-line overflow-y-auto border border-line">
        {monsters === null && <p className="px-2.5 py-2 text-[13px] text-muted">Loading monsters...</p>}
        {monsters && matches.length === 0 && <p className="px-2.5 py-2 text-[13px] text-muted">No matches</p>}
        {matches.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onAdd(m, n)}
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-raised"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{m.name}</span>
              <span className="block truncate text-[11px] capitalize text-faint">
                {m.size} {m.type} / {m.hp} hit points / Armor Class {m.ac}
              </span>
            </span>
            <span className="shrink-0 text-[11px] text-muted">Challenge {crText(m.cr)}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex justify-between gap-2">
        <Btn onClick={() => onAdd({ ...blankMonster(), name: q.trim() || "Enemy" }, n)}>Add a custom enemy</Btn>
        <Btn variant="accent" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Sheet>
  );
}

const csv = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function EnemyEditor({ e, onSave, onClose }: { e: Enemy; onSave: (e: Enemy) => void; onClose: () => void }) {
  const [d, setD] = useState(e);
  const m = d.stats;
  const setM = (patch: Partial<MonsterData>) => setD({ ...d, stats: { ...m, ...patch } });
  const num = (v: string) => Number(v.replace(/[^\d-]/g, "")) || 0;
  const field = (label: string, el: ReactNode) => (
    <label className="flex flex-col gap-1 text-[12px] text-muted">
      {label}
      {el}
    </label>
  );
  return (
    <Sheet open wide onClose={onClose} title={`Edit ${e.name}`}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {field("Name", <input value={d.name} onChange={(x) => setD({ ...d, name: x.target.value })} className={input} />)}
          {field(
            "Hit points now",
            <input inputMode="numeric" value={d.hp} onChange={(x) => setD({ ...d, hp: num(x.target.value) })} className={input} />,
          )}
          {field(
            "Most hit points",
            <input inputMode="numeric" value={m.hp} onChange={(x) => setM({ hp: Math.max(1, num(x.target.value)) })} className={input} />,
          )}
          {field("Armor Class", <input inputMode="numeric" value={m.ac} onChange={(x) => setM({ ac: num(x.target.value) })} className={input} />)}
          {field("Size", <input value={m.size} onChange={(x) => setM({ size: x.target.value })} className={input} />)}
          {field("Type", <input value={m.type} onChange={(x) => setM({ type: x.target.value })} className={input} />)}
          {field("Speed", <input value={m.speed} onChange={(x) => setM({ speed: x.target.value })} className={input} />)}
          {field(
            "Challenge",
            <input inputMode="decimal" value={m.cr} onChange={(x) => setM({ cr: Number(x.target.value) || 0 })} className={input} />,
          )}
        </div>
        <div className="grid grid-cols-6 gap-1">
          {ABILITIES.map(({ id: a }) => (
            <label key={a} className="flex flex-col gap-1 text-center text-[10px] uppercase text-faint">
              {a}
              <input
                inputMode="numeric"
                value={m.abilities[a]}
                onChange={(x) => setM({ abilities: { ...m.abilities, [a]: num(x.target.value) } })}
                className={`${input} text-center`}
              />
            </label>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {field(
            "Takes half damage from",
            <input value={m.resist.join(", ")} onChange={(x) => setM({ resist: csv(x.target.value) })} placeholder="fire, cold" className={input} />,
          )}
          {field(
            "Takes no damage from",
            <input value={m.immune.join(", ")} onChange={(x) => setM({ immune: csv(x.target.value) })} placeholder="poison" className={input} />,
          )}
          {field(
            "Takes extra damage from",
            <input
              value={m.vulnerable.join(", ")}
              onChange={(x) => setM({ vulnerable: csv(x.target.value) })}
              placeholder="radiant"
              className={input}
            />,
          )}
          {field(
            "Can't be",
            <input
              value={m.conditionImmune.join(", ")}
              onChange={(x) => setM({ conditionImmune: csv(x.target.value) })}
              placeholder="Poisoned, Charmed"
              className={input}
            />,
          )}
        </div>
        {field(
          "What players see",
          <textarea
            rows={2}
            value={d.description ?? ""}
            onChange={(x) => setD({ ...d, description: x.target.value || undefined })}
            placeholder="A hunched figure in a red cloak"
            className="border border-line bg-bg px-2 py-1 text-[13px] outline-none focus:border-accent"
          />,
        )}
        {field(
          "Your notes",
          <textarea
            rows={2}
            value={d.notes ?? ""}
            onChange={(x) => setD({ ...d, notes: x.target.value || undefined })}
            placeholder="Flees below half hit points"
            className="border border-line bg-bg px-2 py-1 text-[13px] outline-none focus:border-accent"
          />,
        )}
        <BlocksEditor title="Traits" list={m.traits} onChange={(traits) => setM({ traits })} />
        <BlocksEditor title="Actions" list={m.actions} onChange={(actions) => setM({ actions })} />
        <BlocksEditor title="Bonus actions" list={m.bonusActions ?? []} onChange={(bonusActions) => setM({ bonusActions })} />
        <BlocksEditor title="Reactions" list={m.reactions ?? []} onChange={(reactions) => setM({ reactions })} />
      </div>
      <div className="sticky bottom-0 -mx-4 mt-4 flex justify-end gap-2 border-t border-line bg-panel px-4 py-3">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn
          variant="accent"
          disabled={!d.name.trim()}
          onClick={() => {
            onSave({ ...d, name: d.name.trim(), hp: Math.max(0, Math.min(d.hp, d.stats.hp)) });
            onClose();
          }}
        >
          Save
        </Btn>
      </div>
    </Sheet>
  );
}

function BlocksEditor({ title, list, onChange }: { title: string; list: MonsterBlock[]; onChange: (l: MonsterBlock[]) => void }) {
  const set = (i: number, patch: Partial<MonsterBlock>) => onChange(list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  return (
    <section className="border border-line">
      <header className="flex items-center justify-between border-b border-line px-2.5 py-1">
        <h4 className="text-[11px] font-medium uppercase tracking-wider text-muted">{title}</h4>
        <Btn variant="ghost" className="h-7 text-accent" onClick={() => onChange([...list, { name: "", text: "" }])}>
          Add
        </Btn>
      </header>
      <div className="divide-y divide-line">
        {list.length === 0 && <p className="px-2.5 py-1.5 text-[12px] text-muted">Empty</p>}
        {list.map((b, i) => (
          <div key={i} className="flex flex-col gap-1 p-2">
            <div className="flex gap-2">
              <input
                placeholder="Name, like Scimitar"
                value={b.name}
                onChange={(x) => set(i, { name: x.target.value })}
                className={`${input} flex-1`}
              />
              <Btn
                variant="ghost"
                className="h-8 w-8 px-0 text-faint"
                title={`Remove ${b.name || "this"}`}
                onClick={() => onChange(list.filter((_, j) => j !== i))}
              >
                x
              </Btn>
            </div>
            <textarea
              rows={2}
              placeholder="Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage."
              value={b.text}
              onChange={(x) => set(i, { text: x.target.value })}
              className="border border-line bg-bg px-2 py-1 text-[12px] outline-none focus:border-accent"
            />
          </div>
        ))}
      </div>
    </section>
  );
}
