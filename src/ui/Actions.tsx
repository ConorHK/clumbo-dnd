import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import { d20, roll, sign } from "../model/rules";
import type { Send } from "./App";
import { Btn, Card, Dice } from "./kit";
import { Term } from "./tips";
import { useToast } from "./toast";
import { SpellRow } from "./Spells";

export function Actions({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const toast = useToast();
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
                <div className="truncate text-[13px] font-medium">{a.name}</div>
                <div className="text-[11px] text-faint">
                  {a.range} / {a.type}
                </div>
              </div>
              <Btn
                className="w-16 tabular-nums"
                onClick={() => {
                  const r = d20(a.bonus);
                  toast({ text: `${a.name} to hit: ${r.total}`, detail: `d20 ${r.rolls[0]} ${sign(a.bonus)}` });
                }}
              >
                <Dice className="text-accent" />
                {sign(a.bonus)}
              </Btn>
              <Btn
                className="w-24 tabular-nums"
                onClick={() => {
                  const r = roll(a.damage);
                  toast({ text: `${a.name} damage: ${r.total}`, detail: `${a.damage} [${r.rolls.join(", ")}]` });
                }}
              >
                <Dice className="text-accent" />
                {a.damage}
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
