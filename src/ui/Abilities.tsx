import type { Ability, Character, Skill } from "../model/types";
import type { RollKind } from "../model/effects";
import { ABILITIES, SKILLS, abilityMod, abilityName, auraBonus, passive, saveBonus, sign, skillBonus, skillRank } from "../model/rules";
import { Card } from "./kit";
import { Die } from "./dice";
import { Term } from "./tips";
import { ModeTags, useD20, useMods } from "./roller";

export function Abilities({ c }: { c: Character }) {
  return (
    <Card title={<Term k="Abilities" />} tour="abilities">
      <div className="grid grid-cols-3 [&>*:nth-child(n+4)]:border-t [&>*:not(:nth-child(3n+1))]:border-l [&>*]:border-line">
        {ABILITIES.map((a) => (
          <AbilityCell key={a.id} c={c} a={a} />
        ))}
      </div>
    </Card>
  );
}

function AbilityCell({ c, a }: { c: Character; a: (typeof ABILITIES)[number] }) {
  const d20 = useD20();
  const m = abilityMod(c, a.id);
  const shown = m + useMods("check", a.id).flat;
  return (
    <button
      type="button"
      title={`${a.name} ${c.abilities[a.id]}`}
      data-find={`ability:${a.id}`}
      onClick={() => d20(`${a.name} check`, m, "check", a.id)}
      className="px-2.5 py-1.5 text-left transition-colors hover:bg-raised"
    >
      <div className="flex gap-1">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-medium text-muted">{a.name}</div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold tabular-nums">{sign(shown)}</span>
            <ModeTags kind="check" ability={a.id} />
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-center justify-between">
          <span className="text-[11px] font-medium text-faint tabular-nums">{c.abilities[a.id]}</span>
          <Die className="text-accent/70" />
        </div>
      </div>
    </button>
  );
}

const dot = { none: "border-faint", prof: "bg-accent border-accent", expert: "bg-warn border-warn" };

export function SavesSkills({ c, parts = "all" }: { c: Character; parts?: "all" | "saves" | "skills" }) {
  return (
    <div className="flex flex-col gap-4">
      {parts !== "skills" && (
        <>
          <Card
            title={<Term k="Saving Throws" />}
            right={auraBonus(c) ? <span className="text-[11px] text-faint">Aura of Protection {sign(auraBonus(c))}</span> : undefined}
          >
            <div className="grid grid-cols-2 p-1">
              {ABILITIES.map((a) => (
                <Row
                  key={a.id}
                  rank={c.saveProfs.includes(a.id) ? "prof" : "none"}
                  name={a.name}
                  label={`${a.name} save`}
                  bonus={saveBonus(c, a.id)}
                  kind="save"
                  ability={a.id}
                />
              ))}
            </div>
          </Card>
          <Card title={<Term k="Passive Scores" />}>
            <div className="grid grid-cols-3 divide-x divide-line">
              {(["perception", "insight", "investigation"] as const).map((id) => (
                <div key={id} data-find={`passive:${id}`} className="px-3 py-2">
                  <div className="truncate text-[11px] text-muted capitalize">{id}</div>
                  <div className="text-sm font-semibold tabular-nums">{passive(c, id)}</div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
      {parts !== "saves" && (
        <Card
          title={<Term k="Skills" />}
          tour="skills"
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
            {SKILLS.map((s) => (
              <Row
                key={s.id}
                rank={skillRank(c, s.id)}
                name={s.name}
                label={s.name}
                tag={abilityName(s.ability)}
                bonus={skillBonus(c, s)}
                kind="check"
                ability={s.ability}
                skill={s.id}
              />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Row({
  rank,
  name,
  label,
  tag,
  bonus,
  kind,
  ability,
  skill,
}: {
  rank: keyof typeof dot;
  name: string;
  label: string;
  tag?: string;
  bonus: number;
  kind: RollKind;
  ability: Ability;
  skill?: Skill;
}) {
  const d20 = useD20();
  const shown = bonus + useMods(kind, ability, skill).flat;
  return (
    <button
      type="button"
      data-find={skill ? `skill:${skill}` : `save:${ability}`}
      onClick={() => d20(label, bonus, kind, ability, skill)}
      className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[13px] hover:bg-raised"
    >
      <span className={`size-2 shrink-0 rounded-full border ${dot[rank]}`} />
      <span className="flex-1 truncate">{name}</span>
      <ModeTags kind={kind} ability={ability} skill={skill} />
      {tag && <span className="text-[11px] text-faint">{tag}</span>}
      <Die className="text-accent/60" />
      <span className="w-8 text-right font-medium tabular-nums">{sign(shown)}</span>
    </button>
  );
}
