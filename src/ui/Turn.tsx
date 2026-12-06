import { useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, push, uid } from "../model/db";
import { scheduleSync } from "../model/sync";
import type { SheetState } from "../model/reduce";
import type { Character } from "../model/types";
import { attacksPerAction } from "../model/rules";
import { speedOf } from "../model/effects";
import { playerView, revealerOf, type EncounterView, type EnemyView } from "../model/encounter";
import type { Send } from "./App";
import { Btn, Sheet, Switch } from "./kit";
import { setTurnHelper, useTurnHelper } from "./turnPref";
import { useToast } from "./toast";
import { BONUS_ACTION, featuresUsing, isAction, isBonus, isReaction, itemsUsing } from "../model/actions";
import { allEffects } from "./roller";
import { AttackCard } from "./Actions";
import { SpellRow, isReady } from "./Spells";
import { EnemyCard, StatusBadge } from "./EnemyCard";
import { actOn, useEncounters } from "./encounters";
import { PlayerInitiative } from "./Initiative";

const ACTIONS = [
  { name: "Dash", text: "Move up to your speed again this turn." },
  { name: "Disengage", text: "Your movement doesn't provoke opportunity attacks this turn." },
  { name: "Dodge", text: "Until your next turn, attacks against you have disadvantage and you have advantage on Dexterity saves." },
  { name: "Help", text: "Give an ally advantage on their next check, or on their next attack against an enemy within 5 feet of you." },
  { name: "Hide", text: "Out of sight, make a Dexterity (Stealth) check with a difficulty of 15." },
  { name: "Influence", text: "Persuade, deceive or scare a creature with a Charisma check." },
  { name: "Ready", text: "Pick a trigger and an action. When the trigger happens, take that action as your reaction." },
  { name: "Search", text: "Make a Wisdom check to spot or find something." },
  { name: "Study", text: "Make an Intelligence check to recall what you know about a creature or thing." },
  { name: "Utilize", text: "Use an object, like opening a door or pulling a lever." },
];

function useRunning(c: Character) {
  const campaign = useLiveQuery(() => db.campaigns.filter((x) => !x.deleted && x.members.includes(c.id)).first(), [c.id]);
  const { list } = useEncounters(campaign?.id);
  if (!campaign || !list) return { campaign, running: [] as EncounterView[] };
  const running = list.dm ? list.encounters.filter((e) => e.state === "open").map((e) => playerView(e, [c.id])) : list.encounters;
  return { campaign, running };
}

export function EncounterBanner({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const { campaign, running } = useRunning(c);
  const [open, setOpen] = useState<string | null>(null);
  const view = running.find((e) => e.id === open);
  if (!campaign || running.length === 0) return null;
  return (
    <>
      {running.map((e) => (
        <div key={e.id} className="mt-3 flex items-center gap-3 border border-accent/40 bg-accent/10 px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-[13px]">
            {e.turn === c.id ? "Your turn in " : ""}
            <b className="font-semibold">{e.name}</b>
            {e.turn === c.id ? "" : " is running"}
          </span>
          <Btn variant="accent" onClick={() => setOpen(e.id)}>
            Open encounter
          </Btn>
        </div>
      ))}
      {view && <TurnPanel c={c} s={s} send={send} view={view} campaignId={campaign.id} onClose={() => setOpen(null)} />}
    </>
  );
}

interface Turn {
  target?: string;
  action?: string;
  bonus?: string;
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="flex items-center gap-2 text-[13px] font-semibold">
        <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[11px] text-on-accent">{n}</span>
        {title}
      </h4>
      <div className="flex flex-col gap-2 pl-7">{children}</div>
    </section>
  );
}

function Option({ name, text, on, onPick, children }: { name: string; text?: string; on: boolean; onPick: () => void; children?: ReactNode }) {
  return (
    <div className={`border ${on ? "border-accent bg-accent/5" : "border-line"}`}>
      <button type="button" onClick={onPick} className="flex w-full items-start gap-2 px-2.5 py-2 text-left hover:bg-raised">
        <span className={`mt-0.5 size-3.5 shrink-0 rounded-full border ${on ? "border-accent bg-accent" : "border-faint"}`} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium">{name}</span>
          {text && <span className="block text-[12px] text-muted">{text}</span>}
        </span>
      </button>
      {on && children && <div className="border-t border-line">{children}</div>}
    </div>
  );
}

function TurnPanel({
  c,
  s,
  send,
  view,
  campaignId,
  onClose,
}: {
  c: Character;
  s: SheetState;
  send: Send;
  view: EncounterView;
  campaignId: string;
  onClose: () => void;
}) {
  const helper = useTurnHelper();
  const [turn, setTurn] = useState<Turn>({});
  const alive = view.enemies.filter((e) => !e.defeated);
  const target = view.enemies.find((e) => e.id === turn.target);
  const perAction = attacksPerAction(c);
  const speed = speedOf(c.speed, allEffects(s), s.exhaustion);
  const ready = s.spells.filter((sp) => isReady(sp, s, c));
  const actionSpells = ready.filter((sp) => isAction(sp.castingTime));
  const bonusSpells = ready.filter((sp) => isBonus(sp.castingTime));
  const reactionSpells = ready.filter((sp) => isReaction(sp.castingTime));
  const bonusFeatures = featuresUsing(c, s, BONUS_ACTION);
  const potions = s.items.filter((i) => /potion/i.test(i.name) && i.qty > 0);
  const bonusItems = itemsUsing(s, BONUS_ACTION);
  const set = (patch: Partial<Turn>) => setTurn((t) => ({ ...t, ...patch }));
  const chosen = ACTIONS.find((a) => a.name === turn.action);

  return (
    <Sheet
      open
      wide
      onClose={onClose}
      title={view.name}
      right={
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[12px] text-muted">
          Turn helper
          <Switch on={helper} label="Turn helper" onChange={setTurnHelper} />
        </label>
      }
    >
      <div className="mb-4">
        <PlayerInitiative c={c} view={view} />
      </div>
      {view.allies.length > 0 && (
        <section className="mb-4 border border-line">
          <h4 className="border-b border-line px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">Allies</h4>
          <div className="divide-y divide-line">
            {view.allies.map((x) => (
              <EnemyCard key={x.id} e={x} />
            ))}
          </div>
        </section>
      )}
      {!helper ? (
        <Enemies c={c} view={view} campaignId={campaignId} concentration={s.concentration} />
      ) : (
        <div className="flex flex-col gap-4">
          <Step n={1} title="Who or what are you focused on?">
            {alive.length === 0 && <p className="text-[12px] text-muted">No enemies left standing.</p>}
            <div className="flex flex-wrap gap-1.5">
              {alive.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => set({ target: turn.target === e.id ? undefined : e.id })}
                  className={`flex items-center gap-1.5 border px-2 py-1 text-[13px] ${turn.target === e.id ? "border-accent bg-accent/10" : "border-line hover:border-faint"}`}
                >
                  {e.name}
                  {e.status && <StatusBadge status={e.status} />}
                </button>
              ))}
            </div>
            {target && (
              <div className="border border-line">
                <EnemyCard e={target} />
              </div>
            )}
          </Step>

          <Step n={2} title="What do you do?">
            <Option
              name="Attack"
              text={perAction.count > 1 ? `Make ${perAction.count} attacks.` : "Make one attack with a weapon."}
              on={turn.action === "Attack"}
              onPick={() => set({ action: "Attack" })}
            >
              <AttackCard c={c} s={s} send={send} readyOnly />
            </Option>
            {actionSpells.length > 0 && (
              <Option
                name="Cast a spell"
                text="Cast a spell that takes an action."
                on={turn.action === "Cast a spell"}
                onPick={() => set({ action: "Cast a spell" })}
              >
                <div className="divide-y divide-line">
                  {actionSpells.map((sp) => (
                    <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
                  ))}
                </div>
              </Option>
            )}
            <div className="flex flex-wrap gap-1.5">
              {ACTIONS.map((a) => (
                <button
                  key={a.name}
                  type="button"
                  onClick={() => set({ action: turn.action === a.name ? undefined : a.name })}
                  className={`border px-2 py-1 text-[13px] ${turn.action === a.name ? "border-accent bg-accent/10" : "border-line hover:border-faint"}`}
                >
                  {a.name}
                </button>
              ))}
            </div>
            {chosen && <p className="text-[12px] text-muted">{chosen.text}</p>}
            <p className="text-[12px] text-muted">
              Or try anything else: swing from a rope, shove a crate, talk your way out. Tell the DM and they say what to roll.
            </p>
          </Step>

          <Step n={3} title="Anything quick on the side?">
            <p className="text-[12px] text-muted">
              {bonusSpells.length + bonusFeatures.length + bonusItems.length + potions.length > 0
                ? "Pick at most one of these bonus actions:"
                : "Bonus actions come from certain spells, features and items. You have none right now."}
            </p>
            {bonusSpells.map((sp) => (
              <div key={sp.id} className="border border-line">
                <SpellRow c={c} s={s} sp={sp} send={send} />
              </div>
            ))}
            {bonusFeatures.map((f) => (
              <Option
                key={f.name}
                name={f.name}
                text={f.text.length > 160 ? `${f.text.slice(0, 160)}...` : f.text}
                on={turn.bonus === f.name}
                onPick={() => set({ bonus: turn.bonus === f.name ? undefined : f.name })}
              />
            ))}
            {bonusItems.map((i) => (
              <Option
                key={i.id}
                name={i.name}
                text={i.description}
                on={turn.bonus === i.id}
                onPick={() => set({ bonus: turn.bonus === i.id ? undefined : i.id })}
              />
            ))}
            {potions.length > 0 && (
              <Option
                name="Drink a potion"
                text={[...new Set(potions.map((p) => p.name))].join(", ")}
                on={turn.bonus === "potion"}
                onPick={() => set({ bonus: turn.bonus === "potion" ? undefined : "potion" })}
              />
            )}
          </Step>

          <Step n={4} title="Where do you go?">
            <p className="text-[12px] text-muted">
              Move up to {turn.action === "Dash" ? speed * 2 : speed} ft, before or after your action. Look around: cover, high ground and loose
              objects all help.
            </p>
          </Step>

          <Step n={5} title="Tell the table">
            <p className="text-[12px] text-muted">Describe what your character does, out loud.</p>
            <div className="flex justify-end">
              <Btn variant="accent" onClick={onClose}>
                Done
              </Btn>
            </div>
          </Step>

          <div className="border-t border-line pt-3">
            <p className="text-[12px] font-semibold">Between turns: one reaction</p>
            <p className="text-[12px] text-muted">When an enemy you can see leaves your reach, make one melee attack against it.</p>
            {reactionSpells.length > 0 && (
              <div className="mt-2 divide-y divide-line border border-line">
                {reactionSpells.map((sp) => (
                  <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
                ))}
              </div>
            )}
          </div>

          <details className="border-t border-line pt-3">
            <summary className="cursor-pointer text-[12px] font-semibold">All enemies ({alive.length} left)</summary>
            <div className="mt-2">
              <Enemies c={c} view={view} campaignId={campaignId} concentration={s.concentration} />
            </div>
          </details>
        </div>
      )}
    </Sheet>
  );
}

function Enemies({ c, view, campaignId, concentration }: { c: Character; view: EncounterView; campaignId: string; concentration?: string | null }) {
  const toast = useToast();
  const revealer = revealerOf(c);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      toast({ text: "That didn't work", detail: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const take = (e: EnemyView, to: "me" | "group", itemId?: string) =>
    run(async () => {
      const got = await actOn(view.id, { kind: "loot", charId: c.id, enemyId: e.id, ...(itemId ? { itemId } : { gold: true }) });
      const owner = to === "me" ? c.id : campaignId;
      if (got.item) await push(owner, { t: "itemAdd", item: { ...got.item, id: uid(), equipped: false } });
      if (got.gold) await push(owner, { t: "gold", delta: got.gold });
      scheduleSync();
      const what = got.item ? got.item.name : `${got.gold} gp`;
      toast({ text: to === "me" ? `${c.name} took ${what}` : `Put ${what} in the group inventory` });
    });

  const reveal = (e: EnemyView) =>
    run(async () => {
      await actOn(view.id, { kind: "mark", charId: c.id, enemyId: e.id });
    });

  const needsMark = revealer && "needs" in revealer && concentration !== revealer.needs;

  return (
    <div className="divide-y divide-line border border-line">
      {view.enemies.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
      {view.enemies.map((e) => (
        <EnemyCard key={e.id} e={e}>
          {revealer && !e.defeated && !e.weaknesses && (
            <div className="flex items-center gap-2">
              <Btn disabled={busy || !!needsMark} onClick={() => reveal(e)}>
                Use {revealer.feature}
              </Btn>
              {needsMark && <span className="text-[11px] text-faint">Cast Hunter's Mark on it first.</span>}
            </div>
          )}
          {e.defeated && (e.loot?.length || e.gold) ? (
            <div className="mt-1 divide-y divide-line border-t border-line">
              {e.gold ? <LootRow name={`${e.gold} gold pieces`} busy={busy} onMe={() => take(e, "me")} onGroup={() => take(e, "group")} /> : null}
              {e.loot?.map((i) => (
                <LootRow key={i.id} name={i.name} busy={busy} onMe={() => take(e, "me", i.id)} onGroup={() => take(e, "group", i.id)} />
              ))}
            </div>
          ) : e.defeated ? (
            <p className="text-[12px] text-faint">Nothing to loot</p>
          ) : null}
        </EnemyCard>
      ))}
    </div>
  );
}

function LootRow({ name, busy, onMe, onGroup }: { name: string; busy: boolean; onMe: () => void; onGroup: () => void }) {
  return (
    <div className="flex items-center gap-2 py-1.5">
      <span className="min-w-0 flex-1 truncate text-[13px]">{name}</span>
      <Btn className="h-7" disabled={busy} onClick={onMe}>
        Take
      </Btn>
      <Btn variant="ghost" className="h-7 text-accent" disabled={busy} onClick={onGroup}>
        To group
      </Btn>
    </div>
  );
}
