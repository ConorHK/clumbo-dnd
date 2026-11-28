import { useEffect, useState, type ReactNode } from "react";
import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import { hasDice, mainDie, roll as rollExpr, sign, type Roll } from "../model/rules";
import { critExpr, ridersFor, type Rider } from "../model/riders";
import type { Send } from "./App";
import { Btn, Card } from "./kit";
import { Die } from "./dice";
import { Term } from "./tips";
import { useRoll, useShowRoll } from "./toast";
import { weaponAttacks } from "../model/items";
import { ModeTags, useD20, useMods } from "./roller";
import { SpellRow, isReady } from "./Spells";

export function Actions({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const roll = useRoll();
  const showRoll = useShowRoll();
  const d20 = useD20();
  const riders = ridersFor(c, s);
  const [muted, setMuted] = useState<string[]>([]);
  const [armed, setArmed] = useState<string[]>([]);
  const [crit, setCrit] = useState(false);

  // A new concentration target starts with its rider switched back on.
  useEffect(() => setMuted([]), [s.concentration]);

  const concentrating = (r: Rider) => !r.spellId || s.concentration === r.spellId;
  const isOn = (r: Rider) => (r.spellId ? concentrating(r) && !muted.includes(r.id) : armed.includes(r.id));
  const active = riders.filter(isOn);
  const toggle = (r: Rider) => {
    if (r.spellId) setMuted((m) => (m.includes(r.id) ? m.filter((x) => x !== r.id) : [...m, r.id]));
    else setArmed((m) => (m.includes(r.id) ? m.filter((x) => x !== r.id) : [...m, r.id]));
  };

  const rollDamage = (a: { name: string; damage: string; type: string }) => {
    const parts = [
      { expr: a.damage, type: a.type, source: "" },
      ...active.map((r) => ({ expr: r.dice, type: r.type ?? a.type, source: r.name })),
    ].map((p) => ({ ...p, expr: crit ? critExpr(p.expr) : p.expr }));
    if (!crit && active.length === 0) {
      roll(`${a.name} damage`, a.damage);
      return;
    }
    const rolls = parts.map((p) => rollExpr(p.expr));
    const result: Roll = {
      expr: parts.map((p) => p.expr).join("+"),
      dice: rolls.flatMap((r) => r.dice),
      total: rolls.reduce((sum, r) => sum + r.total, 0),
    };
    const breakdown = parts.map((p, i) => `${rolls[i]!.total} ${p.type}${p.source ? ` (${p.source})` : ""}`).join(" + ");
    showRoll(`${a.name} damage${crit ? " (critical)" : ""}`, result, [breakdown]);
    setArmed((m) => m.filter((id) => !riders.find((r) => r.id === id)?.oncePerTurn));
    setCrit(false);
  };

  const extra = active.map((r) => `+${crit ? critExpr(r.dice) : r.dice}`).join(" ");
  const attackMods = useMods("attack");
  const quick = s.spells.filter(
    (x) => isReady(x, s, c) && (x.level === 0 || x.castingTime.includes("bonus") || x.castingTime.includes("reaction")),
  );

  const attacks = [...c.attacks, ...weaponAttacks(c, s.items)]
    .map((a) => {
      const item = a.itemId ? s.items.find((i) => i.id === a.itemId) : undefined;
      const ready = !a.itemId || (!!item?.equipped && item.qty > 0);
      return { a, item, ready };
    })
    .filter((x) => !x.a.itemId || x.item)
    .sort((x, y) => Number(y.ready) - Number(x.ready));

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Attacks"
        right={
          <span className="flex gap-3 text-[11px] text-faint">
            <span className="w-16 text-center">
              <Term k="To Hit">To hit</Term>
            </span>
            <span className="w-24 text-center">
              <Term k="Damage" />
            </span>
          </span>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
          <span className="text-[11px] text-faint">On hit, add</span>
          {riders.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={!concentrating(r)}
              title={concentrating(r) ? r.text : `Cast ${r.name} first.`}
              onClick={() => toggle(r)}
              className={`rounded-full border px-2.5 py-1 text-[12px] font-medium ${
                isOn(r) ? "border-accent/40 bg-accent/12 text-accent" : "border-line text-faint"
              } disabled:opacity-50`}
            >
              {r.name} +{r.dice}
              {r.type ? ` ${r.type}` : ""}
              {r.oncePerTurn ? ", once per turn" : ""}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCrit(!crit)}
            title="Double every damage die on the next roll."
            className={`rounded-full border px-2.5 py-1 text-[12px] font-medium ${
              crit ? "border-danger/40 bg-danger/12 text-danger" : "border-line text-faint"
            }`}
          >
            Critical hit
          </button>
        </div>
        <div className="divide-y divide-line">
          {attacks.map(({ a, item, ready }) => (
            <div key={a.name} className="flex items-center gap-3 px-3 py-2.5">
              <div className={`min-w-0 flex-1 ${ready ? "" : "opacity-50"}`}>
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-medium">{a.name}</span>
                  {ready && <ModeTags kind="attack" />}
                </div>
                <div className="text-[11px] text-faint">
                  {ready ? `${a.range} / ${a.type}` : item && item.qty === 0 ? "None left" : "Not equipped"}
                </div>
              </div>
              {!ready && item && item.qty > 0 && (
                <Btn variant="ghost" className="h-7 text-accent" onClick={() => send({ t: "itemEquip", id: item.id, on: true, name: item.name })}>
                  Equip
                </Btn>
              )}
              <Btn
                className="w-16 tabular-nums"
                disabled={!ready}
                onClick={() => d20(`${a.name} to hit`, a.bonus, "attack")}
              >
                <IconLabel icon={<Die className="size-3.5 text-accent" />}>{sign(a.bonus + attackMods.flat)}</IconLabel>
              </Btn>
              <Btn className="min-w-24 whitespace-nowrap tabular-nums" disabled={!ready} onClick={() => rollDamage(a)}>
                {hasDice(a.damage) ? (
                  <IconLabel icon={<Die sides={mainDie(a.damage)} className="size-3.5 text-accent" />}>
                    {crit ? critExpr(a.damage) : a.damage}
                    {extra && <span className="text-accent"> {extra}</span>}
                  </IconLabel>
                ) : (
                  <>
                    {sign(rollExpr(a.damage).total)}
                    {extra && <span className="text-accent"> {extra}</span>}
                  </>
                )}
              </Btn>
            </div>
          ))}
        </div>
      </Card>
      {quick.length > 0 && (
        <Card title={<Term k="Bonus Actions">Bonus actions and reactions</Term>}>
          <div className="divide-y divide-line">
            {quick.map((sp) => (
              <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// A fixed icon column keeps icons and numbers lined up across rows.
function IconLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="grid w-full grid-cols-[14px_1fr] items-center gap-1.5 text-left">
      <span className="flex justify-center">{icon}</span>
      <span>{children}</span>
    </span>
  );
}
