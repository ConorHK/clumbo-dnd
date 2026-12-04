import { useState, type ReactNode } from "react";
import type { Ability, Character } from "../model/types";
import type { ClassData, ContentPack } from "../model/content";
import { useCampaignPacks } from "./packs";
import { saveCharacter } from "../model/db";
import { pinAttacks } from "../model/items";
import { useAppRolls } from "./dicePref";
import { scheduleSync } from "../model/sync";
import { ABILITIES, mod, roll, sign } from "../model/rules";
import { applyLevel, averageHp, classFor, featuresAt, grantsAsi, subclassesFor } from "../model/progression";
import { Btn, Sheet, chipBtn } from "./kit";
import { featureOptions } from "../model/options";
import { choicesOf, withPicks, type Choices } from "../model/choices";
import { LevelSwaps, useFeatures } from "./Choices";
import { useToast } from "./toast";

export function LevelUpButton({ c }: { c: Character }) {
  const packs = useCampaignPacks(c.id);
  const [open, setOpen] = useState(false);
  const cls = packs ? classFor(packs, c.className) : undefined;
  if (!packs || !cls?.levels[c.level]) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={chipBtn}>
        Level up
      </button>
      {open && <LevelUpSheet c={c} packs={packs} cls={cls} onClose={() => setOpen(false)} />}
    </>
  );
}

type AsiMode = "plus2" | "split";

function LevelUpSheet({ c, packs, cls, onClose }: { c: Character; packs: ContentPack[]; cls: ClassData; onClose: () => void }) {
  const toast = useToast();
  const to = c.level + 1;
  const row = cls.levels[to - 1]!;
  const needsSubclass = !c.subclass && to >= cls.subclassLevel;
  const subclasses = subclassesFor(packs, cls);
  const [subclass, setSubclass] = useState<string | undefined>();
  const gained = featuresAt(packs, cls, to, subclass ?? c.subclass);
  const asi = grantsAsi(gained);

  const avg = averageHp(cls.hitDie, c.abilities.con);
  const [hpMode, setHpMode] = useState<"average" | "roll" | "table">("average");
  const appRolls = useAppRolls();
  const [rolled, setRolled] = useState<number | null>(null);
  const [tableDie, setTableDie] = useState("");
  const conMod = mod(c.abilities.con);
  const dieValue = Number(tableDie);
  const tableOk = Number.isInteger(dieValue) && dieValue >= 1 && dieValue <= cls.hitDie;
  const hp = hpMode === "average" ? avg : hpMode === "roll" ? rolled : tableOk ? Math.max(1, dieValue + conMod) : null;

  const [asiMode, setAsiMode] = useState<AsiMode>("plus2");
  const [first, setFirst] = useState<Ability | "">("");
  const [second, setSecond] = useState<Ability | "">("");
  const asiChoice: Partial<Record<Ability, number>> | undefined = !asi
    ? undefined
    : asiMode === "plus2"
      ? first
        ? { [first]: 2 }
        : undefined
      : first && second && first !== second
        ? { [first]: 1, [second]: 1 }
        : undefined;

  const [open, setOpen] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const model = useFeatures(c);
  const [swaps, setSwaps] = useState<Record<string, string[]>>({});
  const choosable = gained
    .map((f) => ({ f, ch: choicesOf({ name: f.name, source: "", text: f.text }, model.ctx) }))
    .filter((x): x is { f: (typeof gained)[number]; ch: Choices } => !!x.ch && !x.ch.multi);
  const picked = choosable.every((x) => picks[x.f.name]);
  const ready = hp !== null && (!needsSubclass || !!subclass) && (!asi || !!asiChoice) && picked;

  const confirm = async () => {
    if (!ready) return;
    const features = c.features.map((f, i) => {
      const ch = model.choices[i];
      const swap = swaps[model.features[i]!.name];
      return ch && swap ? withPicks(model.features[i]!, ch, swap) : f;
    });
    const next = applyLevel({ ...c, features, attacks: pinAttacks(c) }, packs, cls, { hp, subclass, asi: asiChoice, options: picks });
    await saveCharacter(next);
    scheduleSync();
    toast({
      text: `${c.name} is now level ${to}`,
      detail: "Undo is available for 30 seconds.",
      ms: 30_000,
      undo: () => saveCharacter({ ...c, rev: (next.rev ?? 0) + 1 }).then(() => scheduleSync()),
    });
    onClose();
  };

  const slotsAfter = row.slots.length ? row.slots : c.slots;
  const slotRows = slotsAfter.map((n, i) => ({ level: i + 1, now: c.slots[i] ?? 0, next: n })).filter((r) => r.now || r.next);

  return (
    <Sheet open onClose={onClose} title={`Level up to ${cls.name} ${to}`}>
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto pr-1">
        <Section title="Hit points">
          <div className="flex gap-2">
            <Choice on={hpMode === "average"} onClick={() => setHpMode("average")}>
              Take the average: +{avg}
            </Choice>
            {appRolls && (
              <Choice on={hpMode === "roll"} onClick={() => setHpMode("roll")}>
                Roll here
              </Choice>
            )}
            <Choice on={hpMode === "table"} onClick={() => setHpMode("table")}>
              I rolled at the table
            </Choice>
          </div>
          {hpMode === "table" && (
            <label className="mt-2 flex items-center gap-2 text-[13px]">
              <span>My d{cls.hitDie} showed</span>
              <input
                inputMode="numeric"
                autoFocus
                value={tableDie}
                onChange={(e) => setTableDie(e.target.value.replace(/\D/g, ""))}
                className="h-9 w-16 border border-line bg-bg px-2 text-center tabular-nums outline-none focus:border-accent"
              />
              {tableOk ? (
                <span>
                  +{hp} HP{" "}
                  <span className="text-faint">
                    ({dieValue} {sign(conMod)} Constitution)
                  </span>
                </span>
              ) : (
                tableDie && <span className="text-danger">Enter 1 to {cls.hitDie}</span>
              )}
            </label>
          )}
          {hpMode === "roll" && (
            <div className="mt-2 flex items-center gap-2">
              <Btn onClick={() => setRolled(Math.max(1, roll(`1d${cls.hitDie}`).total + conMod))}>{rolled === null ? "Roll" : "Roll again"}</Btn>
              {rolled !== null && (
                <span className="text-[13px]">
                  +{rolled} HP{" "}
                  <span className="text-faint">
                    (d{cls.hitDie} {sign(mod(c.abilities.con))} Constitution)
                  </span>
                </span>
              )}
            </div>
          )}
          <p className="mt-1 text-[11px] text-faint">
            Max HP goes from {c.maxHp} to {c.maxHp + (hp ?? 0)}.
          </p>
        </Section>

        {needsSubclass && (
          <Section title={`Choose your ${cls.name.toLowerCase()} subclass`}>
            <div className="flex flex-col gap-2">
              {subclasses.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-start gap-2 border border-line p-2">
                  <input type="radio" name="subclass" className="mt-1" checked={subclass === s.name} onChange={() => setSubclass(s.name)} />
                  <span>
                    <span className="block text-[13px] font-medium">{s.name}</span>
                    <span className="block text-[12px] text-muted">{s.text}</span>
                  </span>
                </label>
              ))}
              {subclasses.length === 0 && <p className="text-[13px] text-muted">No subclasses in the loaded rules.</p>}
            </div>
          </Section>
        )}

        {asi && (
          <Section title="Ability score improvement">
            <div className="flex gap-2">
              <Choice on={asiMode === "plus2"} onClick={() => setAsiMode("plus2")}>
                +2 to one
              </Choice>
              <Choice on={asiMode === "split"} onClick={() => setAsiMode("split")}>
                +1 to two
              </Choice>
            </div>
            <div className="mt-2 flex gap-2">
              <AbilitySelect c={c} value={first} onChange={setFirst} />
              {asiMode === "split" && <AbilitySelect c={c} value={second} onChange={setSecond} exclude={first} />}
            </div>
            <p className="mt-1 text-[11px] text-faint">Scores cap at 20. You can take a feat instead; add it under Features afterwards.</p>
          </Section>
        )}

        <Section title="New features">
          {gained.length === 0 ? (
            <p className="text-[13px] text-muted">No new features at this level.</p>
          ) : (
            <div className="divide-y divide-line border border-line">
              {gained.map((f) => (
                <div key={f.id} className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setOpen(open === f.id ? null : f.id)}
                    className="flex w-full items-center justify-between text-left"
                  >
                    <span className="text-[13px] font-medium">{f.name}</span>
                    <span className="text-[11px] text-faint">{open === f.id ? "Hide" : "Read"}</span>
                  </button>
                  {open === f.id && <FeatureText text={f.text} />}
                </div>
              ))}
            </div>
          )}
        </Section>
        {choosable.map(({ f, ch }) => (
          <Section key={f.id} title={`Choose for ${f.name}`}>
            <div className="flex flex-col gap-1.5">
              {ch.options.map((o) => (
                <label key={o.name} className="flex cursor-pointer items-start gap-2 border border-line p-2">
                  <input
                    type="radio"
                    name={f.id}
                    className="mt-1"
                    checked={picks[f.name] === o.name}
                    onChange={() => setPicks((p) => ({ ...p, [f.name]: o.name }))}
                  />
                  <span>
                    <span className="block text-[13px] font-medium">{o.name}</span>
                    <span className="block text-[12px] text-muted">{o.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </Section>
        ))}

        <LevelSwaps model={model} swaps={swaps} onSwap={(name, p) => setSwaps((s) => ({ ...s, [name]: p }))} />

        {cls.spellcasting && (
          <Section title="Spellcasting">
            <div className="divide-y divide-line border border-line text-[13px]">
              {slotRows.map((r) => (
                <Change key={r.level} label={`${ordinal(r.level)}-level spell slots`} now={r.now} next={r.next} />
              ))}
              {row.prepared !== undefined && (
                <Change label="Spells you can prepare" now={c.preparedMax ?? cls.levels[c.level - 1]?.prepared ?? 0} next={row.prepared} />
              )}
              {row.cantrips !== undefined && (
                <Change label="Cantrips you know" now={cls.levels[c.level - 1]?.cantrips ?? row.cantrips} next={row.cantrips} />
              )}
            </div>
            <p className="mt-1 text-[11px] text-faint">Add or swap spells in the Spells tab after levelling up.</p>
          </Section>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="accent" disabled={!ready} onClick={confirm}>
          Level up
        </Btn>
      </div>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</div>
      {children}
    </div>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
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

function AbilitySelect({
  c,
  value,
  onChange,
  exclude,
}: {
  c: Character;
  value: Ability | "";
  onChange: (a: Ability | "") => void;
  exclude?: Ability | "";
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Ability | "")}
      className="h-9 flex-1 border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent"
    >
      <option value="">Choose an ability</option>
      {ABILITIES.filter((a) => a.id !== exclude && c.abilities[a.id] < 20).map((a) => (
        <option key={a.id} value={a.id}>
          {a.name} ({c.abilities[a.id]})
        </option>
      ))}
    </select>
  );
}

const ordinal = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;

function Change({ label, now, next }: { label: string; now: number; next: number }) {
  const note = now === next ? "same" : now === 0 ? "new" : `was ${now}`;
  return (
    <div className="flex items-baseline justify-between gap-3 px-3 py-2">
      <span className="text-muted">{label}</span>
      <span>
        <span className="font-semibold tabular-nums">{next}</span>{" "}
        <span className={`text-[11px] ${now === next ? "text-faint" : "text-ok"}`}>({note})</span>
      </span>
    </div>
  );
}

function FeatureText({ text }: { text: string }) {
  const { intro, options, after } = featureOptions(text);
  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      <p className="whitespace-pre-line text-[12px] leading-relaxed text-muted">{intro}</p>
      {options.map((o) => (
        <div key={o.name} className="border border-line bg-raised px-2.5 py-1.5">
          <span className="block text-[12px] font-semibold">{o.name}</span>
          <span className="block text-[12px] text-muted">{o.text}</span>
        </div>
      ))}
      {after && <p className="whitespace-pre-line text-[12px] leading-relaxed text-muted">{after}</p>}
    </div>
  );
}
