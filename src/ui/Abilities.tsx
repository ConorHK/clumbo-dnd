import type { Character } from "../model/types";
import { ABILITIES, SKILLS, abilityMod, d20, passive, saveBonus, sign, skillBonus, skillRank } from "../model/rules";
import { Card } from "./kit";
import { useToast } from "./toast";

function useRoller() {
  const toast = useToast();
  return (label: string, bonus: number) => {
    const r = d20(bonus);
    const nat = r.rolls[0];
    const flair = nat === 20 ? " (nat 20)" : nat === 1 ? " (nat 1)" : "";
    toast({ text: `${label}: ${r.total}${flair}`, detail: `d20 ${nat} ${sign(bonus)}` });
  };
}

export function Abilities({ c }: { c: Character }) {
  const rollIt = useRoller();
  return (
    <div className="grid grid-cols-6 divide-x divide-line rounded-lg border border-line bg-panel">
      {ABILITIES.map((a) => {
        const m = abilityMod(c, a.id);
        return (
          <button
            key={a.id}
            type="button"
            title={`${a.name} ${c.abilities[a.id]}`}
            onClick={() => rollIt(`${a.name} check`, m)}
            className="py-1.5 text-center transition-colors first:rounded-l-lg last:rounded-r-lg hover:bg-raised"
          >
            <div className="text-[10px] font-semibold uppercase text-muted">{a.id}</div>
            <div className="text-sm font-semibold tabular-nums">{sign(m)}</div>
            <div className="text-[10px] text-faint tabular-nums">{c.abilities[a.id]}</div>
          </button>
        );
      })}
    </div>
  );
}

const dot = { none: "border-faint", prof: "bg-accent border-accent", expert: "bg-warn border-warn" };

export function SavesSkills({ c }: { c: Character }) {
  const rollIt = useRoller();
  return (
    <div className="flex flex-col gap-4">
      <Card title="Saving throws">
        <div className="grid grid-cols-2 p-1">
          {ABILITIES.map((a) => {
            const b = saveBonus(c, a.id);
            return (
              <Row
                key={a.id}
                rank={c.saveProfs.includes(a.id) ? "prof" : "none"}
                name={a.name}
                bonus={b}
                onClick={() => rollIt(`${a.name} save`, b)}
              />
            );
          })}
        </div>
      </Card>
      <Card
        title="Skills"
        right={
          <span className="text-[11px] text-faint">
            Passive Per {passive(c, "perception")} / Ins {passive(c, "insight")} / Inv {passive(c, "investigation")}
          </span>
        }
      >
        <div className="p-1">
          {SKILLS.map((s) => {
            const b = skillBonus(c, s);
            return (
              <Row
                key={s.id}
                rank={skillRank(c, s.id)}
                name={s.name}
                tag={s.ability}
                bonus={b}
                onClick={() => rollIt(s.name, b)}
              />
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function Row({ rank, name, tag, bonus, onClick }: {
  rank: keyof typeof dot;
  name: string;
  tag?: string;
  bonus: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-raised"
    >
      <span className={`size-2 shrink-0 rounded-full border ${dot[rank]}`} />
      <span className="flex-1 truncate">{name}</span>
      {tag && <span className="text-[10px] uppercase text-faint">{tag}</span>}
      <span className="w-8 text-right font-medium tabular-nums">{sign(bonus)}</span>
    </button>
  );
}
