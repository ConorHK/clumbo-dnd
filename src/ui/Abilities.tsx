import type { Character } from "../model/types";
import { ABILITIES, SKILLS, abilityMod, abilityName, d20, passive, saveBonus, sign, skillBonus, skillRank } from "../model/rules";
import { Card, Dice } from "./kit";
import { Term } from "./tips";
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
    <div className="grid grid-cols-3 divide-line rounded-lg border border-line bg-panel [&>*:nth-child(n+4)]:border-t [&>*:not(:nth-child(3n+1))]:border-l [&>*]:border-line">
      {ABILITIES.map((a) => {
        const m = abilityMod(c, a.id);
        return (
          <button
            key={a.id}
            type="button"
            title={`${a.name} ${c.abilities[a.id]}`}
            onClick={() => rollIt(`${a.name} check`, m)}
            className="px-2.5 py-1.5 text-left transition-colors hover:bg-raised"
          >
            <div className="truncate text-[11px] font-medium text-muted">{a.name}</div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold tabular-nums">{sign(m)}</span>
              <span className="whitespace-nowrap text-[11px] text-faint tabular-nums">score {c.abilities[a.id]}</span>
              <Dice className="ml-auto text-accent/70" />
            </div>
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
      <Card title={<Term k="Saving Throws" />}>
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
      <Card title={<Term k="Passive Scores" />}>
        <div className="grid grid-cols-3 divide-x divide-line">
          {(["perception", "insight", "investigation"] as const).map((id) => (
            <div key={id} className="px-3 py-2">
              <div className="truncate text-[11px] text-muted capitalize">{id}</div>
              <div className="text-sm font-semibold tabular-nums">{passive(c, id)}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card
        title={<Term k="Skills" />}
        right={
          <span className="flex items-center gap-3 text-[11px] text-faint">
            <span className="flex items-center gap-1">
              <span className={`size-2 rounded-full border ${dot.prof}`} />
              <Term k="Proficient" />
            </span>
            <span className="flex items-center gap-1">
              <span className={`size-2 rounded-full border ${dot.expert}`} />
              <Term k="Expertise" />
            </span>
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
                tag={abilityName(s.ability)}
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
      {tag && <span className="text-[11px] text-faint">{tag}</span>}
      <Dice className="text-accent/60" />
      <span className="w-8 text-right font-medium tabular-nums">{sign(bonus)}</span>
    </button>
  );
}
