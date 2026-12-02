import type { MonsterBlock, MonsterData } from "../model/content";
import { ABILITIES, mod, sign } from "../model/rules";
import { diceOnly } from "../model/encounter";
import { Btn } from "./kit";
import { useRoll } from "./toast";

export const crText = (cr: number) => (cr === 0.125 ? "1/8" : cr === 0.25 ? "1/4" : cr === 0.5 ? "1/2" : String(cr));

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

export function StatBlock({ name, m }: { name: string; m: MonsterData }) {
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
