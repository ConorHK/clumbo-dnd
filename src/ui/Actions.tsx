import type { ReactNode } from "react";
import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import { hasDice, mainDie, roll as rollExpr, sign } from "../model/rules";
import type { Send } from "./App";
import { Btn, Card } from "./kit";
import { Die } from "./dice";
import { Term } from "./tips";
import { useRoll } from "./toast";
import { weaponAttacks } from "../model/items";
import { ModeTags, useD20, useMods } from "./roller";
import { SpellRow, isReady } from "./Spells";

export function Actions({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const roll = useRoll();
  const d20 = useD20();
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
              <Btn className="w-24 tabular-nums" disabled={!ready} onClick={() => roll(`${a.name} damage`, a.damage)}>
                {hasDice(a.damage) ? (
                  <IconLabel icon={<Die sides={mainDie(a.damage)} className="size-3.5 text-accent" />}>{a.damage}</IconLabel>
                ) : (
                  sign(rollExpr(a.damage).total)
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
