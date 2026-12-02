import { useState, type ReactNode } from "react";
import type { MonsterBlock, MonsterData } from "../model/content";
import { ABILITIES } from "../model/rules";
import type { Enemy } from "../model/encounter";
import { Btn, Sheet } from "./kit";
import { fieldInput } from "./kit";

const csv = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export function EnemyEditor({ e, onSave, onClose }: { e: Enemy; onSave: (e: Enemy) => void; onClose: () => void }) {
  const [d, setD] = useState(e);
  const m = d.stats;
  const setM = (patch: Partial<MonsterData>) => setD({ ...d, stats: { ...m, ...patch } });
  const num = (v: string) => Number(v.replace(/[^\d-]/g, "")) || 0;
  const field = (label: string, el: ReactNode) => (
    <label className="flex flex-col gap-1 text-[12px] text-muted">
      {label}
      {el}
    </label>
  );
  return (
    <Sheet open wide onClose={onClose} title={`Edit ${e.name}`}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {field("Name", <input value={d.name} onChange={(x) => setD({ ...d, name: x.target.value })} className={fieldInput} />)}
          {field(
            "Hit points now",
            <input inputMode="numeric" value={d.hp} onChange={(x) => setD({ ...d, hp: num(x.target.value) })} className={fieldInput} />,
          )}
          {field(
            "Most hit points",
            <input inputMode="numeric" value={m.hp} onChange={(x) => setM({ hp: Math.max(1, num(x.target.value)) })} className={fieldInput} />,
          )}
          {field(
            "Armor Class",
            <input inputMode="numeric" value={m.ac} onChange={(x) => setM({ ac: num(x.target.value) })} className={fieldInput} />,
          )}
          {field("Size", <input value={m.size} onChange={(x) => setM({ size: x.target.value })} className={fieldInput} />)}
          {field("Type", <input value={m.type} onChange={(x) => setM({ type: x.target.value })} className={fieldInput} />)}
          {field("Speed", <input value={m.speed} onChange={(x) => setM({ speed: x.target.value })} className={fieldInput} />)}
          {field(
            "Challenge",
            <input inputMode="decimal" value={m.cr} onChange={(x) => setM({ cr: Number(x.target.value) || 0 })} className={fieldInput} />,
          )}
        </div>
        <div className="grid grid-cols-6 gap-1">
          {ABILITIES.map(({ id: a }) => (
            <label key={a} className="flex flex-col gap-1 text-center text-[10px] uppercase text-faint">
              {a}
              <input
                inputMode="numeric"
                value={m.abilities[a]}
                onChange={(x) => setM({ abilities: { ...m.abilities, [a]: num(x.target.value) } })}
                className={`${fieldInput} text-center`}
              />
            </label>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {field(
            "Takes half damage from",
            <input
              value={m.resist.join(", ")}
              onChange={(x) => setM({ resist: csv(x.target.value) })}
              placeholder="fire, cold"
              className={fieldInput}
            />,
          )}
          {field(
            "Takes no damage from",
            <input value={m.immune.join(", ")} onChange={(x) => setM({ immune: csv(x.target.value) })} placeholder="poison" className={fieldInput} />,
          )}
          {field(
            "Takes extra damage from",
            <input
              value={m.vulnerable.join(", ")}
              onChange={(x) => setM({ vulnerable: csv(x.target.value) })}
              placeholder="radiant"
              className={fieldInput}
            />,
          )}
          {field(
            "Can't be",
            <input
              value={m.conditionImmune.join(", ")}
              onChange={(x) => setM({ conditionImmune: csv(x.target.value) })}
              placeholder="Poisoned, Charmed"
              className={fieldInput}
            />,
          )}
        </div>
        {field(
          "What players see",
          <textarea
            rows={2}
            value={d.description ?? ""}
            onChange={(x) => setD({ ...d, description: x.target.value || undefined })}
            placeholder="A hunched figure in a red cloak"
            className="border border-line bg-bg px-2 py-1 text-[13px] outline-none focus:border-accent"
          />,
        )}
        {field(
          "Your notes",
          <textarea
            rows={2}
            value={d.notes ?? ""}
            onChange={(x) => setD({ ...d, notes: x.target.value || undefined })}
            placeholder="Flees below half hit points"
            className="border border-line bg-bg px-2 py-1 text-[13px] outline-none focus:border-accent"
          />,
        )}
        <BlocksEditor title="Traits" list={m.traits} onChange={(traits) => setM({ traits })} />
        <BlocksEditor title="Actions" list={m.actions} onChange={(actions) => setM({ actions })} />
        <BlocksEditor title="Bonus actions" list={m.bonusActions ?? []} onChange={(bonusActions) => setM({ bonusActions })} />
        <BlocksEditor title="Reactions" list={m.reactions ?? []} onChange={(reactions) => setM({ reactions })} />
      </div>
      <div className="sticky bottom-0 -mx-4 mt-4 flex justify-end gap-2 border-t border-line bg-panel px-4 py-3">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn
          variant="accent"
          disabled={!d.name.trim()}
          onClick={() => {
            onSave({ ...d, name: d.name.trim(), hp: Math.max(0, Math.min(d.hp, d.stats.hp)) });
            onClose();
          }}
        >
          Save
        </Btn>
      </div>
    </Sheet>
  );
}

function BlocksEditor({ title, list, onChange }: { title: string; list: MonsterBlock[]; onChange: (l: MonsterBlock[]) => void }) {
  const set = (i: number, patch: Partial<MonsterBlock>) => onChange(list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  return (
    <section className="border border-line">
      <header className="flex items-center justify-between border-b border-line px-2.5 py-1">
        <h4 className="text-[11px] font-medium uppercase tracking-wider text-muted">{title}</h4>
        <Btn variant="ghost" className="h-7 text-accent" onClick={() => onChange([...list, { name: "", text: "" }])}>
          Add
        </Btn>
      </header>
      <div className="divide-y divide-line">
        {list.length === 0 && <p className="px-2.5 py-1.5 text-[12px] text-muted">Empty</p>}
        {list.map((b, i) => (
          <div key={i} className="flex flex-col gap-1 p-2">
            <div className="flex gap-2">
              <input
                placeholder="Name, like Scimitar"
                value={b.name}
                onChange={(x) => set(i, { name: x.target.value })}
                className={`${fieldInput} flex-1`}
              />
              <Btn
                variant="ghost"
                className="h-8 w-8 px-0 text-faint"
                title={`Remove ${b.name || "this"}`}
                onClick={() => onChange(list.filter((_, j) => j !== i))}
              >
                x
              </Btn>
            </div>
            <textarea
              rows={2}
              placeholder="Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage."
              value={b.text}
              onChange={(x) => set(i, { text: x.target.value })}
              className="border border-line bg-bg px-2 py-1 text-[12px] outline-none focus:border-accent"
            />
          </div>
        ))}
      </div>
    </section>
  );
}
