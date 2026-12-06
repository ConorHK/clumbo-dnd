import type { ReactNode } from "react";
import { nextTurn, orderView, placeSlot, validInit, type Encounter, type EncounterView, type Slot, type SlotView } from "../model/encounter";
import type { Campaign, Character } from "../model/types";
import { initiative, mod, roll, sign } from "../model/rules";
import { Btn, Card, fieldInput } from "./kit";
import { Die } from "./dice";
import { useToast } from "./toast";
import { useMember } from "./campaignData";
import { actOn } from "./encounters";

const readInit = (text: string) => {
  const n = Number(text.trim());
  return text.trim() && validInit(n) ? n : null;
};

function InitInput({ value, hint, label, onSet }: { value?: number; hint: string; label: string; onSet: (n: number) => void }) {
  const commit = (el: HTMLInputElement) => {
    const n = readInit(el.value);
    if (n !== null && n !== value) onSet(n);
    else if (n === null && el.value.trim()) el.value = value === undefined ? "" : String(value);
  };
  return (
    <input
      key={value}
      inputMode="numeric"
      aria-label={label}
      defaultValue={value ?? ""}
      placeholder={hint}
      onBlur={(ev) => commit(ev.target)}
      onKeyDown={(ev) => ev.key === "Enter" && commit(ev.currentTarget)}
      className={`${fieldInput} w-16 text-center tabular-nums`}
    />
  );
}

function Chevron({ up }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`size-4 shrink-0 ${up ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function OrderRow({
  s,
  current,
  next,
  mine,
  onPick,
  children,
}: {
  s: SlotView;
  current: boolean;
  next: boolean;
  mine?: boolean;
  onPick?: () => void;
  children?: ReactNode;
}) {
  const label = s.defeated
    ? "Defeated"
    : current
      ? mine
        ? "Your turn"
        : "Their turn"
      : next
        ? mine
          ? "You are up next"
          : "Up next"
        : s.enemy
          ? "Enemy"
          : s.ally
            ? "Ally"
            : "Party";
  const body = (
    <>
      {!onPick && <Die value={s.init} className={`size-9 ${s.enemy ? "text-danger" : "text-accent"}`} />}
      <span className="min-w-0">
        <span className={`block truncate text-[14px] ${mine || current ? "font-semibold" : "font-medium"} ${s.defeated ? "line-through" : ""}`}>
          {s.name}
        </span>
        <span className={`block text-[11px] ${current || (next && mine) ? "font-medium text-accent" : "text-faint"}`}>{label}</span>
      </span>
    </>
  );
  return (
    <div className={`flex items-center gap-2 py-1.5 pl-0 pr-3 ${current ? "bg-accent/10" : ""} ${s.defeated ? "opacity-50" : ""}`}>
      <span className={`w-1 self-stretch ${current ? "bg-accent" : ""}`} />
      {onPick ? (
        <button
          type="button"
          onClick={onPick}
          title={current ? "Clear the current turn" : `Make it ${s.name}'s turn`}
          className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch pl-2 text-left"
        >
          {body}
        </button>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-2.5 pl-2">{body}</span>
      )}
      {children}
    </div>
  );
}

export function OrderList({ view, mine }: { view: Pick<EncounterView, "order" | "turn">; mine?: string }) {
  if (view.order.length === 0) return <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>;
  const next = view.turn ? nextTurn(view.order, view.turn) : undefined;
  return (
    <div className="divide-y divide-line">
      {view.order.map((s) => (
        <OrderRow key={s.id} s={s} current={s.id === view.turn} next={s.id === next && s.id !== view.turn} mine={s.id === mine} />
      ))}
    </div>
  );
}

export function PlayerInitiative({ c, view }: { c: Character; view: EncounterView }) {
  const toast = useToast();
  const me = view.order.find((s) => s.id === c.id);
  const set = async (init: number) => {
    try {
      await actOn(view.id, { kind: "init", charId: c.id, init });
      toast({ text: `${c.name} is in at ${init}` });
    } catch (err) {
      toast({ text: "Could not save initiative", detail: (err as Error).message });
    }
  };
  return (
    <section className="border border-line">
      <header className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <h4 className="flex-1 text-[11px] font-medium uppercase tracking-wider text-muted">Turn order</h4>
        <label className="flex items-center gap-2 text-[12px] text-muted">
          {me ? "Your initiative" : `Roll d20 ${sign(initiative(c))}, enter it`}
          <InitInput value={me?.init} hint={`d20${sign(initiative(c))}`} label="Your initiative" onSet={set} />
        </label>
      </header>
      <OrderList view={view} mine={c.id} />
    </section>
  );
}

const slotsOf = (e: Encounter) => (e.order ?? []).filter((s) => s.kind === "char" || e.enemies.some((x) => x.id === s.id));

export function DmInitiative({ enc, campaign, save }: { enc: Encounter; campaign: Campaign; save: (change: (e: Encounter) => Encounter) => void }) {
  const toast = useToast();
  const order = orderView(enc, true);
  const listed = new Set(order.map((s) => s.id));
  const waitingEnemies = enc.enemies.filter((x) => !listed.has(x.id));
  const waitingChars = campaign.members.filter((id) => !listed.has(id));

  const place = (slot: Slot) => save((e) => ({ ...e, order: placeSlot(slotsOf(e), slot) }));
  const rollEnemy = (x: Encounter["enemies"][number]) => roll(`1d20${sign(mod(x.stats.abilities.dex))}`).total;
  const rollAll = () => {
    const slots = waitingEnemies.map((x): Slot => ({ id: x.id, kind: "enemy", name: x.name, init: rollEnemy(x) }));
    save((e) => {
      const o = slotsOf(e);
      return { ...e, order: slots.filter((s) => !o.some((x) => x.id === s.id)).reduce(placeSlot, o) };
    });
  };
  const move = (id: string, by: -1 | 1) =>
    save((e) => {
      const o = slotsOf(e);
      const i = o.findIndex((s) => s.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= o.length) return e;
      [o[i], o[j]] = [o[j]!, o[i]!];
      return { ...e, order: o };
    });
  const remove = (id: string) => save((e) => ({ ...e, order: slotsOf(e).filter((s) => s.id !== id), turn: e.turn === id ? undefined : e.turn }));
  const setTurn = (turn: string | undefined) => save((e) => ({ ...e, turn }));
  const next = enc.turn ? nextTurn(order, enc.turn) : undefined;
  const clear = () => {
    const before = { order: enc.order, turn: enc.turn };
    save((e) => ({ ...e, order: [], turn: undefined }));
    toast({ text: "Turn order cleared", undo: () => save((e) => ({ ...e, ...before })) });
  };

  return (
    <Card title="Initiative" tour="initiative">
      <div className="divide-y divide-line">
        {order.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {order.map((s, i) => (
          <OrderRow
            key={s.id}
            s={s}
            current={s.id === enc.turn}
            next={s.id === next && s.id !== enc.turn}
            onPick={() => setTurn(s.id === enc.turn ? undefined : s.id)}
          >
            <InitInput
              value={s.init}
              hint="0"
              label={`${s.name} initiative`}
              onSet={(init) => place({ id: s.id, kind: s.enemy || s.ally ? "enemy" : "char", name: s.name, init })}
            />
            <Btn variant="ghost" className="h-7 w-7 px-0" title={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(s.id, -1)}>
              <Chevron up />
            </Btn>
            <Btn
              variant="ghost"
              className="h-7 w-7 px-0"
              title={`Move ${s.name} down`}
              disabled={i === order.length - 1}
              onClick={() => move(s.id, 1)}
            >
              <Chevron />
            </Btn>
            <Btn variant="ghost" className="h-7 w-7 px-0 text-faint" title={`Remove ${s.name}`} onClick={() => remove(s.id)}>
              <svg viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" strokeLinecap="round" />
              </svg>
            </Btn>
          </OrderRow>
        ))}
      </div>
      {waitingChars.length + waitingEnemies.length > 0 && (
        <section className="border-t border-line">
          <header className="flex items-center gap-2 px-3 py-1.5">
            <h4 className="flex-1 text-[11px] font-medium uppercase tracking-wider text-muted">Not in the order</h4>
            {waitingEnemies.length > 0 && (
              <Btn variant="ghost" className="h-7 text-accent" onClick={rollAll}>
                {waitingEnemies.some((x) => x.ally) ? "Roll for allies and enemies" : "Roll for enemies"}
              </Btn>
            )}
          </header>
          <div className="divide-y divide-line">
            {waitingChars.map((id) => (
              <WaitingChar key={id} id={id} onSet={(c, init) => place({ id: c.id, kind: "char", name: c.name, init })} />
            ))}
            {waitingEnemies.map((x) => (
              <WaitingRow key={x.id} name={x.name} hint={`d20${sign(mod(x.stats.abilities.dex))}`}>
                <Btn variant="ghost" className="h-7 text-accent" onClick={() => place({ id: x.id, kind: "enemy", name: x.name, init: rollEnemy(x) })}>
                  Roll
                </Btn>
                <InitInput hint="0" label={`${x.name} initiative`} onSet={(init) => place({ id: x.id, kind: "enemy", name: x.name, init })} />
              </WaitingRow>
            ))}
          </div>
        </section>
      )}
      {order.length > 0 && (
        <div className="flex justify-end border-t border-line px-3 py-1.5">
          <Btn variant="ghost" className="h-7 text-danger" onClick={clear}>
            Clear order
          </Btn>
        </div>
      )}
    </Card>
  );
}

function WaitingRow({ name, hint, children }: { name: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5">
      <span className="min-w-0 flex-1 truncate text-[13px]">{name}</span>
      <span className="text-[11px] tabular-nums text-faint">{hint}</span>
      {children}
    </div>
  );
}

function WaitingChar({ id, onSet }: { id: string; onSet: (c: Character, init: number) => void }) {
  const m = useMember(id);
  if (!m) return null;
  const bonus = initiative(m.c);
  return (
    <WaitingRow name={m.c.name} hint={`d20${sign(bonus)}`}>
      <Btn variant="ghost" className="h-7 text-accent" onClick={() => onSet(m.c, roll(`1d20${sign(bonus)}`).total)}>
        Roll
      </Btn>
      <InitInput hint="0" label={`${m.c.name} initiative`} onSet={(init) => onSet(m.c, init)} />
    </WaitingRow>
  );
}
