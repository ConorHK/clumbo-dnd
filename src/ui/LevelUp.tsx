import { useState, type ReactNode } from "react";
import type { Ability, Character } from "../model/types";
import type { ClassData, ContentPack } from "../model/content";
import { usePacks } from "../model/content";
import { saveCharacter } from "../model/db";
import { scheduleSync } from "../model/sync";
import { ABILITIES, mod, roll, sign } from "../model/rules";
import { applyLevel, averageHp, classFor, featuresAt, grantsAsi, hasExactUndo, subclassesFor, undoLevel } from "../model/progression";
import { Btn, Sheet } from "./kit";
import { useToast } from "./toast";

export function LevelUpButton({ c }: { c: Character }) {
  const packs = usePacks();
  const [open, setOpen] = useState(false);
  const cls = packs ? classFor(packs, c.className) : undefined;
  if (!packs || !cls || c.level >= 20) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="font-medium text-accent hover:underline">
        Level up
      </button>
      {open && <LevelUpSheet c={c} packs={packs} cls={cls} onClose={() => setOpen(false)} />}
    </>
  );
}

export function UndoLevelButton({ c }: { c: Character }) {
  const packs = usePacks();
  const [open, setOpen] = useState(false);
  const cls = packs ? classFor(packs, c.className) : undefined;
  if (!cls || c.level <= 1) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="font-medium text-muted hover:text-fg hover:underline">
        Undo level up
      </button>
      {open && <UndoSheet c={c} cls={cls} onClose={() => setOpen(false)} />}
    </>
  );
}

function UndoSheet({ c, cls, onClose }: { c: Character; cls: ClassData; onClose: () => void }) {
  const toast = useToast();
  const exact = hasExactUndo(c);
  const [hp, setHp] = useState(String(averageHp(cls.hitDie, c.abilities.con)));
  const lost = Number(hp) || 0;
  const confirm = async () => {
    await saveCharacter(undoLevel(c, cls, lost));
    scheduleSync();
    toast({ text: `${c.name} is back to level ${c.level - 1}` });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={`Undo level ${c.level}`}>
      <div className="flex flex-col gap-3 text-[13px] text-muted">
        <p>
          {c.name} goes back to {cls.name} {c.level - 1}. Features gained at level {c.level} are removed, and spell slots and the
          prepared limit return to level {c.level - 1}.
        </p>
        {exact ? (
          <p>Hit points and ability scores return to exactly what they were before.</p>
        ) : (
          <label className="flex flex-col gap-1">
            <span>
              This level up happened before undo was recorded. How many hit points did it add? The average is{" "}
              {averageHp(cls.hitDie, c.abilities.con)}. Ability score changes are not undone; fix them with Edit.
            </span>
            <input
              inputMode="numeric"
              value={hp}
              onChange={(e) => setHp(e.target.value.replace(/\D/g, ""))}
              className="h-9 w-24 rounded-md border border-line bg-bg px-2 text-fg outline-none focus:border-accent"
            />
            <span className="text-[11px] text-faint">Max HP goes from {c.maxHp} to {Math.max(1, c.maxHp - lost)}.</span>
          </label>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="danger" onClick={confirm}>
          Undo level up
        </Btn>
      </div>
    </Sheet>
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
  const [hpMode, setHpMode] = useState<"average" | "roll">("average");
  const [rolled, setRolled] = useState<number | null>(null);
  const hp = hpMode === "average" ? avg : rolled;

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
  const ready = hp !== null && (!needsSubclass || !!subclass) && (!asi || !!asiChoice);

  const confirm = async () => {
    if (!ready) return;
    await saveCharacter(applyLevel(c, packs, cls, { hp, subclass, asi: asiChoice }));
    scheduleSync();
    toast({ text: `${c.name} is now level ${to}` });
    onClose();
  };

  const slotsBefore = c.slots.join(" / ") || "none";
  const slotsAfter = (row.slots.length ? row.slots : c.slots).join(" / ") || "none";

  return (
    <Sheet open onClose={onClose} title={`Level up to ${cls.name} ${to}`}>
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto pr-1">
        <Section title="Hit points">
          <div className="flex gap-2">
            <Choice on={hpMode === "average"} onClick={() => setHpMode("average")}>
              Take the average: +{avg}
            </Choice>
            <Choice on={hpMode === "roll"} onClick={() => setHpMode("roll")}>
              Roll a d{cls.hitDie}
            </Choice>
          </div>
          {hpMode === "roll" && (
            <div className="mt-2 flex items-center gap-2">
              <Btn onClick={() => setRolled(Math.max(1, roll(`1d${cls.hitDie}`).total + mod(c.abilities.con)))}>
                {rolled === null ? "Roll" : "Roll again"}
              </Btn>
              {rolled !== null && (
                <span className="text-[13px]">
                  +{rolled} HP <span className="text-faint">(d{cls.hitDie} {sign(mod(c.abilities.con))} Constitution)</span>
                </span>
              )}
            </div>
          )}
          <p className="mt-1 text-[11px] text-faint">Max HP goes from {c.maxHp} to {c.maxHp + (hp ?? 0)}.</p>
        </Section>

        {needsSubclass && (
          <Section title={`Choose your ${cls.name.toLowerCase()} subclass`}>
            <div className="flex flex-col gap-2">
              {subclasses.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2">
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
            <div className="divide-y divide-line rounded-lg border border-line">
              {gained.map((f) => (
                <button key={f.id} type="button" onClick={() => setOpen(open === f.id ? null : f.id)} className="block w-full px-3 py-2 text-left">
                  <span className="block text-[13px] font-medium">{f.name}</span>
                  {open === f.id && <span className="mt-1 block whitespace-pre-line text-[12px] text-muted">{f.text}</span>}
                </button>
              ))}
            </div>
          )}
        </Section>

        {cls.spellcasting && (
          <Section title="Spellcasting">
            <ul className="text-[13px] text-muted">
              <li>Spell slots by level: {slotsBefore} to {slotsAfter}</li>
              {row.prepared !== undefined && (
                <li>
                  Prepared spells: {c.preparedMax ?? "?"} to {row.prepared}
                </li>
              )}
              {row.cantrips !== undefined && <li>Cantrips known: {row.cantrips}</li>}
            </ul>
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
      className={`flex-1 rounded-md border px-2 py-2 text-[13px] font-medium ${on ? "border-accent bg-accent/12 text-accent" : "border-line text-muted"}`}
    >
      {children}
    </button>
  );
}

function AbilitySelect({ c, value, onChange, exclude }: {
  c: Character;
  value: Ability | "";
  onChange: (a: Ability | "") => void;
  exclude?: Ability | "";
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Ability | "")}
      className="h-9 flex-1 rounded-md border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent"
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
