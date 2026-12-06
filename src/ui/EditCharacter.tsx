import { useState, type ReactNode } from "react";
import type { Ability, Character, Skill } from "../model/types";
import { saveCharacter } from "../model/db";
import { pinAttacks } from "../model/items";
import { scheduleSync } from "../model/sync";
import { ABILITIES, SKILLS, mod, sign } from "../model/rules";
import { Btn, Sheet, chipBtn } from "./kit";
import { useToast } from "./toast";
import { useCampaignPacks } from "./packs";

export function EditButton({ c }: { c: Character }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={chipBtn}>
        Edit
      </button>
      {open && <EditSheet c={c} onClose={() => setOpen(false)} />}
    </>
  );
}

const field = "h-9 w-full border border-line bg-bg px-2 text-[14px] outline-none focus:border-accent";
const num = (v: string, fallback: number) => (v.trim() === "" || Number.isNaN(Number(v)) ? fallback : Number(v));

function NumInput({ value, onChange, min = -99, max = 999 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const [text, setText] = useState(String(value));
  return (
    <input
      inputMode="numeric"
      value={text}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d-]/g, "");
        setText(t);
        if (/^-?\d+$/.test(t)) onChange(Math.max(min, Math.min(max, Number(t))));
      }}
      onBlur={() => setText(String(value))}
      className={field}
    />
  );
}

type Rank = "none" | "prof" | "expert";
const nextRank: Record<Rank, Rank> = { none: "prof", prof: "expert", expert: "none" };
const rankLabel: Record<Rank, string> = { none: "Untrained", prof: "Proficient", expert: "Expertise" };

function EditSheet({ c, onClose }: { c: Character; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<Character>(c);
  const set = (patch: Partial<Character>) => setD((x) => ({ ...x, ...patch }));
  const classes = (useCampaignPacks(c.id) ?? []).flatMap((p) => p.classes ?? []);

  const rank = (s: Skill): Rank => (d.skillExpertise.includes(s) ? "expert" : d.skillProfs.includes(s) ? "prof" : "none");
  const cycle = (s: Skill) => {
    const r = nextRank[rank(s)];
    set({
      skillProfs: r === "none" ? d.skillProfs.filter((x) => x !== s) : [...new Set([...d.skillProfs, s])],
      skillExpertise: r === "expert" ? [...d.skillExpertise, s] : d.skillExpertise.filter((x) => x !== s),
    });
  };
  const toggleSave = (a: Ability) => set({ saveProfs: d.saveProfs.includes(a) ? d.saveProfs.filter((x) => x !== a) : [...d.saveProfs, a] });

  const save = async () => {
    if (!d.name.trim()) return;
    await saveCharacter({ ...d, attacks: pinAttacks({ ...c, attacks: d.attacks }), name: d.name.trim(), rev: (c.rev ?? 0) + 1 });
    scheduleSync();
    toast({ text: `Saved ${d.name.trim()}` });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={`Edit ${c.name}`}>
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto pr-1">
        <Section title="Basics">
          <Field label="Name">
            <input value={d.name} onChange={(e) => set({ name: e.target.value })} className={field} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Species">
              <input value={d.race} onChange={(e) => set({ race: e.target.value })} className={field} />
            </Field>
            <Field label="Background">
              <input value={d.background ?? ""} onChange={(e) => set({ background: e.target.value || undefined })} className={field} />
            </Field>
            <Field label="Class">
              <input list="class-names" value={d.className} onChange={(e) => set({ className: e.target.value })} className={field} />
              <datalist id="class-names">
                {classes.map((x) => (
                  <option key={x.id} value={x.name} />
                ))}
              </datalist>
            </Field>
            <Field label="Subclass">
              <input value={d.subclass ?? ""} onChange={(e) => set({ subclass: e.target.value || undefined })} className={field} />
            </Field>
          </div>
        </Section>

        <Section title="Ability scores">
          <div className="grid grid-cols-3 gap-2">
            {ABILITIES.map((a) => (
              <Field key={a.id} label={`${a.name} (${sign(mod(d.abilities[a.id]))})`}>
                <NumInput value={d.abilities[a.id]} min={1} max={30} onChange={(n) => set({ abilities: { ...d.abilities, [a.id]: n } })} />
              </Field>
            ))}
          </div>
        </Section>

        <Section title="Combat">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Level">
              <NumInput value={d.level} min={1} max={20} onChange={(n) => set({ level: n })} />
            </Field>
            <Field label="Max hit points">
              <NumInput value={d.maxHp} min={1} onChange={(n) => set({ maxHp: n })} />
            </Field>
            <Field label="Armor Class without armor">
              <NumInput value={d.ac} onChange={(n) => set({ ac: n })} />
            </Field>
            <Field label="Speed in feet">
              <NumInput value={d.speed} min={0} onChange={(n) => set({ speed: n })} />
            </Field>
            <Field label="Extra initiative bonus">
              <NumInput value={d.initBonus} onChange={(n) => set({ initBonus: n })} />
            </Field>
            <Field label="Hit die">
              <select value={d.hitDie} onChange={(e) => set({ hitDie: Number(e.target.value) })} className={field}>
                {[6, 8, 10, 12].map((n) => (
                  <option key={n} value={n}>
                    d{n}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <p className="text-[11px] text-faint">Changing the level here skips level up. Use Level up to gain features and HP.</p>
        </Section>

        <Section title="Saving throws">
          <div className="grid grid-cols-3 gap-1.5">
            {ABILITIES.map((a) => (
              <label key={a.id} className="flex items-center gap-2 border border-line px-2 py-1.5 text-[13px]">
                <input type="checkbox" checked={d.saveProfs.includes(a.id)} onChange={() => toggleSave(a.id)} />
                {a.name}
              </label>
            ))}
          </div>
        </Section>

        <Section title="Skills">
          <p className="mb-1.5 text-[11px] text-faint">Tap a skill to cycle Untrained, Proficient and Expertise.</p>
          <div className="grid grid-cols-2 gap-1.5">
            {SKILLS.map((s) => {
              const r = rank(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => cycle(s.id)}
                  className={`flex items-center justify-between border px-2 py-1.5 text-left text-[13px] ${
                    r === "expert" ? "border-warn/50 bg-warn/10" : r === "prof" ? "border-accent/50 bg-accent/10" : "border-line"
                  }`}
                >
                  <span>{s.name}</span>
                  <span className="text-[11px] text-muted">{rankLabel[r]}</span>
                </button>
              );
            })}
          </div>
        </Section>

        {d.features.length > 0 && (
          <Section title="Features">
            <p className="mb-1.5 text-[11px] text-faint">Remove a feature this character should not have. Save to apply.</p>
            <div className="divide-y divide-line border border-line">
              {d.features.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center gap-2 px-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-[13px]">{f.name}</span>
                  <span className="shrink-0 text-[11px] text-faint">{f.source}</span>
                  <Btn
                    variant="ghost"
                    className="h-7 px-2 text-[12px] text-danger"
                    onClick={() => set({ features: d.features.filter((_, j) => j !== i) })}
                  >
                    Remove
                  </Btn>
                </div>
              ))}
            </div>
          </Section>
        )}

        <Section title="Spellcasting">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Casting ability">
              <select
                value={d.spellcasting ?? ""}
                onChange={(e) => set({ spellcasting: (e.target.value || undefined) as Ability | undefined })}
                className={field}
              >
                <option value="">None</option>
                {ABILITIES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Prepared spell limit">
              <input
                inputMode="numeric"
                value={d.preparedMax ?? ""}
                onChange={(e) =>
                  set({ preparedMax: e.target.value.trim() === "" ? undefined : num(e.target.value.replace(/\D/g, ""), d.preparedMax ?? 0) })
                }
                className={field}
              />
            </Field>
          </div>
        </Section>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="accent" disabled={!d.name.trim()} onClick={save}>
          Save
        </Btn>
      </div>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</div>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[12px] text-muted">{label}</span>
      {children}
    </label>
  );
}
