import { useState, type ReactNode } from "react";
import type { Ability, ArmorType, Item, Skill } from "../model/types";
import { ABILITIES, SKILLS } from "../model/rules";
import { baseItems, baseOf } from "../model/items";
import type { EffectDef } from "../model/effects";
import { Btn, Sheet } from "./kit";
import { Choose, type Choice } from "./Effects";
import { Term } from "./tips";

const KINDS: { v: NonNullable<Item["kind"]>; label: string }[] = [
  { v: "gear", label: "Gear" },
  { v: "armor", label: "Armor" },
  { v: "shield", label: "Shield" },
  { v: "weapon", label: "Weapon" },
];

const ARMOR_TYPES: { v: ArmorType; label: string }[] = [
  { v: "light", label: "Light" },
  { v: "medium", label: "Medium" },
  { v: "heavy", label: "Heavy" },
];

const BONUSES = [0, 1, 2, 3].map((n) => ({ v: n, label: n ? `+${n}` : "None" }));

const field = "h-8 w-full border border-line bg-bg px-2 outline-none focus:border-accent";

export function ItemEditor({
  item,
  onClose,
  onSave,
  heading,
  saveLabel,
}: {
  item: Item;
  onClose: () => void;
  onSave: (i: Item) => void;
  heading?: string;
  saveLabel?: string;
}) {
  const [d, setD] = useState<Item>(item);
  const kind = d.kind ?? "gear";
  const armor = d.armor ?? { base: 11, type: "light" as ArmorType };
  const weapon = d.weapon ?? { damage: "1d6", damageType: "slashing" };
  const fx: Partial<EffectDef> = d.effect ?? {};
  const set = (patch: Partial<Item>) => setD((x) => ({ ...x, ...patch }));
  const setFx = (patch: Partial<EffectDef>) =>
    setD((x) => ({ ...x, effect: { key: "item", name: x.name, text: "", group: "item", ...x.effect, ...patch } }));
  const setFlat = (k: "attack" | "check" | "save", n: number) =>
    setD((x) => ({
      ...x,
      effect: { key: "item", name: x.name, text: "", group: "item", ...x.effect, flat: { ...x.effect?.flat, [k]: n } },
    }));

  const save = () => {
    const clean: Item = { ...d, name: d.name.trim() };
    if (kind !== "armor") delete clean.armor;
    else clean.armor = armor;
    if (kind !== "weapon") delete clean.weapon;
    else clean.weapon = weapon;
    if (kind !== "armor" && kind !== "weapon") delete clean.base;
    if (!clean.bonus) delete clean.bonus;
    if (!clean.description) delete clean.description;
    if (clean.effect) {
      const e = clean.effect;
      const flat = Object.fromEntries(Object.entries(e.flat ?? {}).filter(([, v]) => v));
      const dice = Object.keys(e.dice ?? {}).length;
      const changes = e.attack || e.check || e.save || e.initiative || e.autoFail?.length || e.speedZero || dice || Object.keys(flat).length;
      if (changes) clean.effect = { ...e, name: clean.name, flat };
      else delete clean.effect;
    }
    onSave(clean);
  };

  const title = heading ?? (item.id ? `Edit ${item.name}` : item.name ? `Add ${item.name}` : "New item");

  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1">
        <Field label="Name">
          <input value={d.name} onChange={(e) => set({ name: e.target.value })} className={field} />
        </Field>
        <Field label="Kind of item">
          <Segments options={KINDS} value={kind} onChange={(v) => set({ kind: v })} />
        </Field>

        {(kind === "weapon" || kind === "armor") && (
          <Field label="Base item">
            <select
              value={baseOf(d) ?? ""}
              onChange={(e) => {
                const t = baseItems(kind).find((x) => x.name === e.target.value);
                set(t ? { base: t.name, weapon: t.weapon && { ...t.weapon }, armor: t.armor && { ...t.armor } } : { base: undefined });
              }}
              className={field}
            >
              <option value="">Choose what this is made from</option>
              {baseItems(kind).map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        {kind === "armor" && (
          <>
            <Field label={<Term k="Armor Class" />}>
              <input
                inputMode="numeric"
                value={armor.base}
                onChange={(e) => set({ armor: { ...armor, base: Number(e.target.value.replace(/\D/g, "")) || 0 } })}
                className={field}
              />
            </Field>
            <Field label="Armor type">
              <Segments options={ARMOR_TYPES} value={armor.type} onChange={(v) => set({ armor: { ...armor, type: v } })} />
            </Field>
            <p className="text-[11px] text-faint">Light: add your full Dexterity. Medium: add up to +2 Dexterity. Heavy: no Dexterity.</p>
          </>
        )}

        {kind === "weapon" && (
          <>
            <Field label="Damage dice and type">
              <div className="flex gap-2">
                <input
                  value={weapon.damage}
                  onChange={(e) => set({ weapon: { ...weapon, damage: e.target.value } })}
                  placeholder="1d8"
                  className={field}
                />
                <input
                  value={weapon.damageType}
                  onChange={(e) => set({ weapon: { ...weapon, damageType: e.target.value } })}
                  placeholder="slashing"
                  className={field}
                />
              </div>
            </Field>
            <Field label="Damage with two hands">
              <input
                value={weapon.versatile ?? ""}
                onChange={(e) => set({ weapon: { ...weapon, versatile: e.target.value || undefined } })}
                placeholder="Leave blank for one-handed weapons"
                className={field}
              />
            </Field>
            <Field label="Reach or range">
              <input
                value={weapon.range ?? ""}
                onChange={(e) => set({ weapon: { ...weapon, range: e.target.value || undefined } })}
                placeholder="5 ft, or 80/320 ft for ranged"
                className={field}
              />
            </Field>
            <div className="flex gap-4 text-[13px] text-muted">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={!!weapon.finesse} onChange={(e) => set({ weapon: { ...weapon, finesse: e.target.checked } })} />
                <span>
                  <Term k="Finesse" />: uses Strength or Dexterity, whichever is higher
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={!!weapon.ranged} onChange={(e) => set({ weapon: { ...weapon, ranged: e.target.checked } })} />
                Ranged: uses Dexterity
              </label>
            </div>
          </>
        )}

        <Field label={<Term k="Magic Bonus" />}>
          <Segments options={BONUSES} value={d.bonus ?? 0} onChange={(v) => set({ bonus: v })} />
        </Field>
        <p className="-mt-2 text-[11px] text-faint">
          {kind === "weapon" ? "Adds to attack and damage rolls." : "Adds to Armor Class while equipped."}
        </p>

        <div className="border border-line p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">While equipped</div>
          <p className="mb-2 mt-1 text-[11px] text-faint">
            Leave these on Normal unless the item says otherwise. <Term k="Advantage" />: roll two d20s, keep the higher. <Term k="Disadvantage" />:
            keep the lower.
          </p>
          <div className="flex flex-col gap-2">
            <Choose label="Attack rolls" value={(fx.attack ?? "none") as Choice} onChange={(v) => setFx({ attack: v === "none" ? undefined : v })} />
            <Choose label="Ability checks" value={(fx.check ?? "none") as Choice} onChange={(v) => setFx({ check: v === "none" ? undefined : v })} />
            <Choose label="Saving throws" value={(fx.save ?? "none") as Choice} onChange={(v) => setFx({ save: v === "none" ? undefined : v })} />
            <Choose
              label="Initiative"
              value={(fx.initiative ?? "none") as Choice}
              onChange={(v) => setFx({ initiative: v === "none" ? undefined : v })}
            />
            <Bonus label="Bonus to attacks" value={fx.flat?.attack ?? 0} onChange={(n) => setFlat("attack", n)} />
            <Bonus label="Bonus to checks" value={fx.flat?.check ?? 0} onChange={(n) => setFlat("check", n)} />
            <Bonus label="Bonus to saves" value={fx.flat?.save ?? 0} onChange={(n) => setFlat("save", n)} />
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-[12px] text-muted">Only for skill</span>
              <select
                value={fx.checkOnly?.[0] ?? ""}
                onChange={(e) => setFx({ checkOnly: e.target.value ? [e.target.value as Skill] : undefined })}
                className={field}
              >
                <option value="">Every check</option>
                {SKILLS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-[12px] text-muted">Only for save</span>
              <select
                value={fx.saveOnly?.[0] ?? ""}
                onChange={(e) => setFx({ saveOnly: e.target.value ? [e.target.value as Ability] : undefined })}
                className={field}
              >
                <option value="">Every save</option>
                {ABILITIES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <Field label="Description">
          <textarea
            value={d.description ?? ""}
            onChange={(e) => set({ description: e.target.value || undefined })}
            rows={3}
            placeholder="What it looks like and what it does"
            className="w-full border border-line bg-bg p-2 outline-none focus:border-accent"
          />
        </Field>
        <Field label="Your notes">
          <input value={d.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} className={field} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="accent" disabled={!d.name.trim()} onClick={save}>
          {saveLabel ?? (item.id ? "Save" : "Add item")}
        </Btn>
      </div>
    </Sheet>
  );
}

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
    </div>
  );
}

function Bonus({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-[12px] text-muted">{label}</span>
      <div className="flex-1">
        <Segments options={BONUSES} value={value} onChange={onChange} />
      </div>
    </div>
  );
}

function Segments<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { v: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex border border-line p-0.5">
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          onClick={() => onChange(o.v)}
          className={`flex-1 px-1 py-1 text-[12px] font-medium ${value === o.v ? "bg-raised text-fg" : "text-faint"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
