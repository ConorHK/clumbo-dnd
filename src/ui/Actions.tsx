import type { ReactNode } from "react";
import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import { hasDice, mainDie, roll as rollExpr, sign } from "../model/rules";
import type { Send } from "./App";
import { Btn, Card } from "./kit";
import { Die } from "./dice";
import { Term } from "./tips";
import { useRoll } from "./toast";
import { ModeTags, useD20, useMods } from "./roller";
import { SpellRow } from "./Spells";

export function Actions({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const roll = useRoll();
  const d20 = useD20();
  const attackMods = useMods("attack");
  const quick = c.spells.filter((x) => x.level === 0 || x.castingTime.includes("bonus") || x.castingTime.includes("reaction"));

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
          {c.attacks.map((a) => (
            <div key={a.name} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-medium">{a.name}</span>
                  <ModeTags kind="attack" />
                </div>
                <div className="text-[11px] text-faint">
                  {a.range} / {a.type}
                </div>
              </div>
              <Btn
                className="w-16 tabular-nums"
                onClick={() => d20(`${a.name} to hit`, a.bonus, "attack")}
              >
                <IconLabel icon={<Die className="size-3.5 text-accent" />}>{sign(a.bonus + attackMods.flat)}</IconLabel>
              </Btn>
              <Btn className="w-24 tabular-nums" onClick={() => roll(`${a.name} damage`, a.damage)}>
                {hasDice(a.damage) ? (
                  <IconLabel icon={<Die sides={mainDie(a.damage)} className="size-3.5 text-accent" />}>{a.damage}</IconLabel>
                ) : (
                  <IconLabel>{sign(rollExpr(a.damage).total)}</IconLabel>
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
function IconLabel({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="grid w-full grid-cols-[14px_1fr] items-center gap-1.5 text-left">
      <span className="flex justify-center">{icon}</span>
      <span>{children}</span>
    </span>
  );
}
