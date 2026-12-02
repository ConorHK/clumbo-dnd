import { useState, type ReactNode } from "react";
import type { Ability, Skill } from "../model/types";
import { useCampaignPacks } from "./packs";
import { joinCampaign, saveCharacter, uid } from "../model/db";
import { scheduleSync } from "../model/sync";
import { authStore } from "../model/auth";
import { ABILITIES, SKILLS, mod, sign } from "../model/rules";
import { STANDARD_ARRAY, buildCharacter, finalScores, type Draft } from "../model/create";
import { featuresAt } from "../model/progression";
import { Btn, Card } from "./kit";
import { href } from "./route";

const STEPS = ["Class", "Species", "Background", "Ability scores", "Skills", "Name and review"];

const empty: Draft = {
  name: "",
  classId: "",
  speciesId: "",
  backgroundId: "",
  scores: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  bonusMode: "twoOne",
  skills: [],
};

const skillName = (s: Skill) => SKILLS.find((x) => x.id === s)?.name ?? s;
const abilityName = (a: Ability) => ABILITIES.find((x) => x.id === a)?.name ?? a;

export function Create({ campaignId }: { campaignId?: string }) {
  const packs = useCampaignPacks(undefined, campaignId);
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(empty);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  if (!packs) return <Page>Loading rules...</Page>;
  const classes = packs.flatMap((p) => p.classes ?? []);
  const species = packs.flatMap((p) => p.species ?? []);
  const backgrounds = packs.flatMap((p) => p.backgrounds ?? []);
  if (!classes.length) return <Page>The loaded rules have no classes yet.</Page>;

  const cls = classes.find((c) => c.id === d.classId);
  const sp = species.find((s) => s.id === d.speciesId);
  const bg = backgrounds.find((b) => b.id === d.backgroundId);
  const scores = finalScores(d, bg);
  const assigned = Object.values(d.scores).filter(Boolean);
  const bonusOk = !!bg && (d.bonusMode === "threeOnes" || (!!d.plusTwo && !!d.plusOne && d.plusTwo !== d.plusOne));
  const classSkills = cls ? cls.skillChoices.from.filter((s) => !bg?.skills.includes(s)) : [];

  const done = [
    !!cls,
    !!sp && (!sp.lineages?.length || !!d.lineageId),
    !!bg,
    assigned.length === 6 && bonusOk,
    !!cls && d.skills.length === cls.skillChoices.count,
    d.name.trim().length > 0,
  ];

  const create = async () => {
    if (!cls || !sp || !bg || !done.every(Boolean)) return;
    const c = buildCharacter(d, packs, { cls, species: sp, bg }, { id: uid(), owner: authStore.get().user?.id });
    await saveCharacter(c);
    if (campaignId) await joinCampaign(campaignId, c.id);
    scheduleSync();
    location.hash = href.sheet(c.id);
  };

  return (
    <Page>
      <a href={campaignId ? href.campaign(campaignId) : href.home} className="text-[12px] text-muted hover:text-fg">
        {campaignId ? "Back to campaign" : "Home"}
      </a>
      <h1 className="text-xl font-semibold tracking-tight">Create a character</h1>
      <div className="flex flex-wrap gap-1.5">
        {STEPS.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => (i <= step || done.slice(0, i).every(Boolean)) && setStep(i)}
            className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${
              i === step ? "bg-accent text-white" : done[i] ? "bg-ok/12 text-ok" : "bg-raised text-faint"
            }`}
          >
            {i + 1}. {s}
          </button>
        ))}
      </div>

      {step === 0 && (
        <Pick
          title="Choose a class"
          hint="Your class is what you do best: fighting, sneaking, casting spells, or a mix."
          options={classes.map((c) => ({
            id: c.id,
            name: c.name,
            detail: `Hit die d${c.hitDie}. Saves: ${c.saves.map(abilityName).join(", ")}.${c.spellcasting ? ` Casts spells with ${abilityName(c.spellcasting.ability)}.` : ""}`,
            more: featuresAt(packs, c, 1)
              .map((f) => f.name)
              .join(", "),
          }))}
          value={d.classId}
          onPick={(id) => set({ classId: id, skills: [] })}
        />
      )}

      {step === 1 && (
        <Pick
          title="Choose a species"
          hint="Your species gives you traits like darkvision or extra speed."
          options={species.map((s) => ({
            id: s.id,
            name: s.name,
            detail: `${s.size}, speed ${s.speed} ft.`,
            more: s.traits
              .filter((t) => (t.level ?? 1) <= 1)
              .map((t) => t.name)
              .join(", "),
          }))}
          value={d.speciesId}
          onPick={(id) => set({ speciesId: id, lineageId: undefined })}
        />
      )}

      {step === 1 && sp?.lineages?.length ? (
        <Pick
          title={`Choose a ${sp.name} lineage`}
          hint="Your lineage adds traits on top of your species."
          options={sp.lineages.map((l) => ({ id: l.id, name: l.name, detail: l.traits.map((t) => t.name).join(", ") }))}
          value={d.lineageId ?? ""}
          onPick={(id) => set({ lineageId: id })}
        />
      ) : null}

      {step === 2 && (
        <Pick
          title="Choose a background"
          hint="Your background is your life before adventuring. It raises three ability scores and gives skills and a feat."
          options={backgrounds.map((b) => ({
            id: b.id,
            name: b.name,
            detail: `Raises ${b.abilities.map(abilityName).join(", ")}. Skills: ${b.skills.map(skillName).join(", ")}.`,
            more: [b.feat && `Feat: ${b.feat}`, b.tool && `Tool: ${b.tool}`].filter(Boolean).join(". "),
          }))}
          value={d.backgroundId}
          onPick={(id) => {
            const granted = backgrounds.find((b) => b.id === id)?.skills ?? [];
            set({ backgroundId: id, plusTwo: undefined, plusOne: undefined, skills: d.skills.filter((s) => !granted.includes(s)) });
          }}
        />
      )}

      {step === 3 && (
        <Card title="Ability scores">
          <div className="flex flex-col gap-3 p-3">
            <p className="text-[13px] text-muted">
              Give each ability one number from {STANDARD_ARRAY.join(", ")}. Put the highest in what your class uses most.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ABILITIES.map((a) => {
                const free = STANDARD_ARRAY.filter((n) => {
                  const used = Object.values(d.scores).filter((v) => v === n).length;
                  const inArray = STANDARD_ARRAY.filter((v) => v === n).length;
                  return used < inArray || d.scores[a.id] === n;
                });
                return (
                  <label key={a.id} className="flex flex-col gap-1 border border-line p-2">
                    <span className="text-[12px] font-medium text-muted">{a.name}</span>
                    <select
                      value={d.scores[a.id] || ""}
                      onChange={(e) => set({ scores: { ...d.scores, [a.id]: Number(e.target.value) } })}
                      className="h-8 border border-line bg-bg px-1 text-[13px] outline-none"
                    >
                      <option value="">Pick</option>
                      {[...new Set(free)].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                    {d.scores[a.id] > 0 && (
                      <span className="text-[12px] text-faint">
                        Final {scores[a.id]} ({sign(mod(scores[a.id]))})
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            {bg ? (
              <div className="flex flex-col gap-2">
                <p className="text-[13px] text-muted">
                  {bg.name} raises {bg.abilities.map(abilityName).join(", ")}. Choose how:
                </p>
                <div className="flex gap-2">
                  <Toggle on={d.bonusMode === "twoOne"} onClick={() => set({ bonusMode: "twoOne" })}>
                    +2 to one, +1 to another
                  </Toggle>
                  <Toggle on={d.bonusMode === "threeOnes"} onClick={() => set({ bonusMode: "threeOnes" })}>
                    +1 to all three
                  </Toggle>
                </div>
                {d.bonusMode === "twoOne" && (
                  <div className="flex gap-2">
                    <BonusSelect label="+2" options={bg.abilities} value={d.plusTwo} onChange={(a) => set({ plusTwo: a })} />
                    <BonusSelect
                      label="+1"
                      options={bg.abilities.filter((a) => a !== d.plusTwo)}
                      value={d.plusOne}
                      onChange={(a) => set({ plusOne: a })}
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-muted">Choose a background first to apply its bonus.</p>
            )}
          </div>
        </Card>
      )}

      {step === 4 && (
        <Card title="Skills">
          <div className="flex flex-col gap-3 p-3">
            {!cls ? (
              <p className="text-[13px] text-muted">Choose a class first.</p>
            ) : (
              <>
                <p className="text-[13px] text-muted">
                  Pick {cls.skillChoices.count} skills you are trained in.{" "}
                  {bg && `${bg.name} already gives ${bg.skills.map(skillName).join(" and ")}.`}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {classSkills.map((s) => {
                    const on = d.skills.includes(s);
                    const full = d.skills.length >= cls.skillChoices.count;
                    return (
                      <label
                        key={s}
                        className={`flex items-center gap-2 border border-line px-2 py-1.5 text-[13px] ${!on && full ? "opacity-50" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={!on && full}
                          onChange={() => set({ skills: on ? d.skills.filter((x) => x !== s) : [...d.skills, s] })}
                        />
                        {skillName(s)}
                      </label>
                    );
                  })}
                </div>
                <p className="text-[12px] text-faint">
                  {d.skills.length} of {cls.skillChoices.count} chosen
                </p>
              </>
            )}
          </div>
        </Card>
      )}

      {step === 5 && (
        <Card title="Name and review">
          <div className="flex flex-col gap-3 p-3">
            <input
              placeholder="Character name"
              value={d.name}
              onChange={(e) => set({ name: e.target.value })}
              className="h-10 border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent"
            />
            {cls && sp && bg && (
              <ul className="flex flex-col gap-1 text-[13px] text-muted">
                <li>
                  Level 1 {sp.name} {cls.name}, {bg.name}
                </li>
                <li>
                  Hit points {Math.max(1, cls.hitDie + mod(scores.con))}, speed {sp.speed} ft
                </li>
                <li>{ABILITIES.map((a) => `${a.id.toUpperCase()} ${scores[a.id]}`).join(", ")}</li>
                <li>Skills: {[...new Set([...bg.skills, ...d.skills])].map(skillName).join(", ")}</li>
                <li>
                  {cls.startingEquipment.length + bg.equipment.length} kinds of starting gear, {cls.startingGold + bg.gold} gp
                </li>
                {cls.spellcasting && <li>Pick your spells in the Spells tab after creating.</li>}
              </ul>
            )}
            {!done.every(Boolean) && <p className="text-[12px] text-danger">Still to do: {STEPS.filter((_, i) => !done[i]).join(", ")}</p>}
            <Btn variant="accent" className="h-10 text-[14px]" disabled={!done.every(Boolean)} onClick={create}>
              Create character
            </Btn>
          </div>
        </Card>
      )}

      <div className="flex justify-between">
        <Btn variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>
          Back
        </Btn>
        {step < STEPS.length - 1 && (
          <Btn variant="accent" disabled={!done[step]} onClick={() => setStep(step + 1)}>
            Next
          </Btn>
        )}
      </div>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">{children}</div>;
}

function Pick({
  title,
  hint,
  options,
  value,
  onPick,
}: {
  title: string;
  hint: string;
  options: { id: string; name: string; detail: string; more?: string }[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <Card title={title}>
      <p className="px-3 pt-2.5 text-[13px] text-muted">{hint}</p>
      <div className="grid gap-2 p-3 sm:grid-cols-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onPick(o.id)}
            className={`border p-3 text-left transition-colors ${value === o.id ? "border-accent bg-accent/8" : "border-line hover:border-faint"}`}
          >
            <span className="block text-[14px] font-semibold">{o.name}</span>
            <span className="mt-0.5 block text-[12px] text-muted">{o.detail}</span>
            {o.more && <span className="mt-1 block text-[11px] text-faint">{o.more}</span>}
          </button>
        ))}
      </div>
    </Card>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 border px-2 py-2 text-[13px] font-medium ${on ? "border-accent bg-accent/12 text-accent" : "border-line text-muted"}`}
    >
      {children}
    </button>
  );
}

function BonusSelect({ label, options, value, onChange }: { label: string; options: Ability[]; value?: Ability; onChange: (a: Ability) => void }) {
  return (
    <label className="flex flex-1 items-center gap-2 text-[13px]">
      <span className="w-6 font-semibold text-accent">{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value as Ability)}
        className="h-8 flex-1 border border-line bg-bg px-1 outline-none"
      >
        <option value="">Choose</option>
        {options.map((a) => (
          <option key={a} value={a}>
            {abilityName(a)}
          </option>
        ))}
      </select>
    </label>
  );
}
