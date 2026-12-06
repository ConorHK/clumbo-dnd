import { useEffect, useRef, useState } from "react";
import type { Campaign } from "../model/types";
import { CATALOG } from "../model/effects";
import { uid } from "../model/db";
import { enemiesFrom, playerView, shownOf, statusOf, type Encounter, type Enemy, type Shown } from "../model/encounter";
import { useAuth } from "../model/auth";
import { isDm } from "../model/perm";
import { Badge, Btn, Card, Confirm, HpBar, Page, Sheet, Switch } from "./kit";
import { useToast } from "./toast";
import { href } from "./route";
import { DmParty } from "./DmParty";
import { ItemPicker } from "./ItemPicker";
import { useCampaign } from "./campaignData";
import { PartyLookup } from "./PartyLookup";
import { ItemName } from "./itemKit";
import { EnemyCard, StatusBadge } from "./EnemyCard";
import { deleteEncounter, updateEncounter, useEncounters } from "./encounters";
import { HpEntry } from "./HpEntry";
import { fieldInput } from "./kit";
import { StatBlock } from "./StatBlock";
import { MonsterPicker } from "./MonsterPicker";
import { EnemyEditor } from "./EnemyEditor";
import { DmInitiative, OrderList } from "./Initiative";

const STATES = { draft: "Not started", open: "Running", done: "Ended" } as const;
const CONDITIONS = CATALOG.filter((d) => d.group === "condition").map((d) => d.name);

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
          className={`${fieldInput} flex-1`}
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
  const [adding, setAdding] = useState<"enemy" | "ally" | null>(null);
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
      <DmInitiative enc={enc} campaign={campaign} save={save} />

      {(["enemy", "ally"] as const).map((side) => {
        const rows = enc.enemies.filter((x) => !!x.ally === (side === "ally"));
        if (side === "ally" && !rows.length) return null;
        return (
          <Card
            key={side}
            title={side === "ally" ? "Allies" : "Enemies"}
            tour={side === "ally" ? "allies" : "enemies"}
            right={
              <Btn variant="ghost" className="h-7 text-accent" onClick={() => setAdding(side)}>
                {side === "ally" ? "Add allies" : "Add enemies"}
              </Btn>
            }
          >
            <div className="divide-y divide-line">
              {rows.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
              {rows.map((x) => (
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
                  onRemove={() =>
                    save((e) => ({
                      ...e,
                      enemies: e.enemies.filter((y) => y.id !== x.id),
                      order: e.order?.filter((s) => s.id !== x.id),
                      turn: e.turn === x.id ? undefined : e.turn,
                    }))
                  }
                />
              ))}
            </div>
          </Card>
        );
      })}
      {!enc.enemies.some((x) => x.ally) && (
        <div className="-mt-2 flex justify-end">
          <Btn variant="ghost" className="h-7 text-accent" onClick={() => setAdding("ally")}>
            Add allies to the party
          </Btn>
        </div>
      )}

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
          ally={adding === "ally"}
          onClose={() => setAdding(null)}
          onAdd={(m, count) => {
            const ally = adding === "ally";
            save((e) => ({
              ...e,
              enemies: [
                ...e.enemies,
                ...enemiesFrom(
                  m,
                  count,
                  e.enemies.map((x) => x.name),
                ).map((x) => (ally ? { ...x, ally } : x)),
              ],
            }));
            const who = m.name || (ally ? "an ally" : "an enemy");
            toast({ text: count === 1 ? `Added ${who}` : `Added ${m.name} x${count}` });
          }}
        />
      )}
      {preview && (
        <Sheet open wide onClose={() => setPreview(false)} title={`What players see in ${enc.name}`}>
          <div className="mb-3 border border-line">
            <OrderList view={playerView(enc, [])} />
          </div>
          <div className="divide-y divide-line border border-line">
            {playerView(enc, []).enemies.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
            {playerView(enc, []).enemies.map((v) => (
              <EnemyCard key={v.id} e={v} />
            ))}
          </div>
          {playerView(enc, []).allies.length > 0 && (
            <div className="mt-3 divide-y divide-line border border-line">
              {playerView(enc, []).allies.map((v) => (
                <EnemyCard key={v.id} e={v} />
              ))}
            </div>
          )}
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

          <div className="-mx-2.5">
            <ShowRow
              label={e.ally ? "Players see this ally" : "Players see this enemy"}
              hint="Turn off to hide it until it appears"
              on={!e.hidden}
              onChange={(on) => onChange((x) => ({ ...x, hidden: !on }))}
            />
          </div>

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

          {!e.ally && (
            <section>
              <header className="flex items-center justify-between border-b border-line py-1">
                <h4 className="text-[11px] font-medium uppercase tracking-wider text-muted">Loot</h4>
                <Btn variant="ghost" className="h-7 text-accent" onClick={() => setLooting(true)}>
                  Add item
                </Btn>
              </header>
              <div className="divide-y divide-line">
                {e.loot.map((i) => (
                  <div key={i.id} className="flex items-center gap-2 py-1.5">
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
                <label className="flex items-center gap-2 py-1.5 text-[13px]">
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
                    className={`${fieldInput} w-20 tabular-nums`}
                  />
                </label>
              </div>
            </section>
          )}
          {!e.ally && e.loot.length > 0 && <p className="-mt-2 text-[11px] text-faint">Players can take loot once the enemy is defeated.</p>}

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
