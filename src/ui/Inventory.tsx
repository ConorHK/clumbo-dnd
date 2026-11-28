import { useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { SheetState } from "../model/reduce";
import type { Ability, ArmorType, Item, LibraryItem, Skill } from "../model/types";
import { ABILITIES, SKILLS } from "../model/rules";
import { db, saveLibraryItem, uid } from "../model/db";
import { scheduleSync } from "../model/sync";
import { CATEGORIES, categoryOf, itemSummary, itemTags, searchCatalog, type CatalogMatch } from "../model/items";
import type { EffectDef, Tag } from "../model/effects";
import type { Send } from "./App";
import { Badge, Btn, Card, Sheet } from "./kit";
import { Choose, type Choice } from "./Effects";
import { Term } from "./tips";

type Editing = { mode: "inventory"; item: Item } | { mode: "library"; item: LibraryItem };

export function Inventory({ s, send }: { s: SheetState; send: Send }) {
  const [name, setName] = useState("");
  const [gold, setGold] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const library = useLiveQuery(() => db.library.toArray(), []) ?? [];
  const matches = searchCatalog(name, library);

  const add = (m: CatalogMatch) => {
    send({ t: "itemAdd", item: { ...m.template, id: uid(), qty: 1, ...(m.libraryId && { libraryId: m.libraryId }) } });
    setName("");
  };

  const addTyped = () => {
    const n = name.trim();
    if (!n) return;
    const exact = matches.find((m) => m.template.name.toLowerCase() === n.toLowerCase());
    add(exact ?? { template: { name: n, kind: "gear" } });
  };

  const changeGold = (sign: 1 | -1) => {
    const n = Number(gold);
    if (!(n > 0)) return;
    send({ t: "gold", delta: sign * n });
    setGold("");
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="Currency">
        <div className="flex items-center gap-2 p-3">
          <span className="text-2xl font-semibold tabular-nums">{s.gold}</span>
          <span className="text-[13px] text-muted">gp</span>
          <input
            inputMode="numeric"
            placeholder="gp"
            value={gold}
            onChange={(e) => setGold(e.target.value.replace(/\D/g, ""))}
            className="ml-auto h-8 w-20 rounded-md border border-line bg-bg px-2 tabular-nums outline-none focus:border-accent"
          />
          <Btn variant="ok" onClick={() => changeGold(1)}>
            +
          </Btn>
          <Btn variant="danger" onClick={() => changeGold(-1)}>
            -
          </Btn>
        </div>
      </Card>

      <Card title="Add equipment">
        <div className="p-2">
          <div className="flex gap-2">
            <input
              placeholder="Add item, like Breastplate"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTyped()}
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-bg px-2 outline-none focus:border-accent"
            />
            <Btn variant="accent" disabled={!name.trim()} onClick={addTyped}>
              Add
            </Btn>
            <Btn onClick={() => setEditing({ mode: "inventory", item: { id: "", name: name.trim(), qty: 1, kind: "gear" } })}>
              Custom
            </Btn>
          </div>
          {matches.length > 0 && (
            <div className="mt-2 divide-y divide-line rounded-md border border-line">
              {matches.map((m) => (
                <button
                  key={`${m.libraryId ?? "srd"}-${m.template.name}`}
                  type="button"
                  onClick={() => add(m)}
                  className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-raised"
                >
                  <span className="shrink-0 text-[13px] font-medium">{m.template.name}</span>
                  {m.libraryId && <Badge tone="accent">Campaign</Badge>}
                  <span className="ml-auto truncate text-[11px] text-faint">{itemSummary(m.template)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Card>

      {CATEGORIES.map((cat) => {
        const items = s.items.filter((i) => categoryOf(i) === cat.id);
        if (items.length === 0) return null;
        const worn = items.filter((i) => i.equipped).length;
        return (
          <Card
            key={cat.id}
            title={cat.label}
            right={<span className="text-[11px] text-faint">{cat.id === "gear" ? items.length : `${worn} of ${items.length} equipped`}</span>}
          >
            <div className="divide-y divide-line">
              {items.map((i) => (
                <ItemRow key={i.id} i={i} send={send} onEdit={() => setEditing({ mode: "inventory", item: i })} />
              ))}
            </div>
          </Card>
        );
      })}

      <Card
        title="Campaign items"
        right={
          <Btn
            variant="ghost"
            className="h-7 text-accent"
            onClick={() => setEditing({ mode: "library", item: { id: "", name: "", kind: "gear", updatedAt: 0 } })}
          >
            New
          </Btn>
        }
      >
        {library.length === 0 ? (
          <p className="px-3 py-2.5 text-[13px] text-muted">
            Your DM defines rare items here once. Every player can then add them by name.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {[...library]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setEditing({ mode: "library", item: l })}
                  className="block w-full px-3 py-2 text-left hover:bg-raised"
                >
                  <div className="text-[13px] font-medium">{l.name}</div>
                  <div className="truncate text-[11px] text-faint">{itemSummary(l) || l.description}</div>
                </button>
              ))}
          </div>
        )}
      </Card>

      {editing && (
        <ItemEditor
          item={editing.mode === "library" ? { ...editing.item, qty: 1 } : editing.item}
          library={editing.mode === "library"}
          onClose={() => setEditing(null)}
          onSave={async (item) => {
            if (editing.mode === "library") {
              const { qty, equipped, libraryId, notes, ...template } = item;
              await saveLibraryItem({ ...template, id: item.id || uid(), updatedAt: Date.now() });
              scheduleSync();
            } else if (item.id) {
              send({ t: "itemUpdate", item });
            } else {
              send({ t: "itemAdd", item: { ...item, id: uid() } });
              setName("");
            }
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function ItemRow({ i, send, onEdit }: { i: Item; send: Send; onEdit: () => void }) {
  const tags = itemTags(i);
  return (
    <div className={`flex items-center gap-2 px-3 py-2 ${i.qty === 0 ? "opacity-50" : ""}`}>
      <button
        type="button"
        title={i.equipped ? "Unequip" : "Equip"}
        onClick={() => send({ t: "itemEquip", id: i.id, on: !i.equipped, name: i.name })}
        className={`size-4 shrink-0 rounded border ${i.equipped ? "border-accent bg-accent" : "border-faint"}`}
      />
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <div className="truncate text-[13px] font-medium">{i.name}</div>
        {tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {tags.map((t) => (
              <Pill key={t.text} tag={t} dim={!i.equipped && i.kind !== "gear"} />
            ))}
          </div>
        )}
        {i.notes && <div className="mt-0.5 truncate text-[11px] text-faint">{i.notes}</div>}
      </button>
      <div className="flex items-center">
        <Btn variant="ghost" className="h-7 w-7 px-0" onClick={() => send({ t: "itemQty", id: i.id, qty: i.qty - 1 })}>
          -
        </Btn>
        <span className="w-7 text-center text-[13px] tabular-nums">{i.qty}</span>
        <Btn variant="ghost" className="h-7 w-7 px-0" onClick={() => send({ t: "itemQty", id: i.id, qty: i.qty + 1 })}>
          +
        </Btn>
      </div>
      <Btn variant="ghost" className="h-7 w-7 px-0 text-faint" title="Remove" onClick={() => send({ t: "itemRemove", id: i.id })}>
        x
      </Btn>
    </div>
  );
}

const pillTones = {
  accent: "bg-accent/12 text-accent",
  ok: "bg-ok/12 text-ok",
  danger: "bg-danger/12 text-danger",
  muted: "bg-raised text-muted",
};

function Pill({ tag, dim }: { tag: Tag; dim?: boolean }) {
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${pillTones[tag.tone]} ${dim ? "opacity-60" : ""}`}>
      {tag.text}
    </span>
  );
}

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

const field = "h-8 w-full rounded-md border border-line bg-bg px-2 outline-none focus:border-accent";

function ItemEditor({ item, library, onClose, onSave }: {
  item: Item & { updatedAt?: number };
  library: boolean;
  onClose: () => void;
  onSave: (i: Item) => void;
}) {
  const [d, setD] = useState<Item>(() => {
    const { updatedAt, ...rest } = item;
    return rest;
  });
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
    if (!clean.bonus) delete clean.bonus;
    if (!clean.description) delete clean.description;
    if (clean.effect) {
      const e = clean.effect;
      const flat = Object.fromEntries(Object.entries(e.flat ?? {}).filter(([, v]) => v));
      const changes = e.attack || e.check || e.save || e.initiative || Object.keys(flat).length;
      if (changes) clean.effect = { ...e, name: clean.name, flat };
      else delete clean.effect;
    }
    onSave(clean);
  };

  const title = library ? (item.id ? "Edit campaign item" : "New campaign item") : item.id ? `Edit ${item.name}` : "New custom item";

  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1">
        <Field label="Name">
          <input value={d.name} onChange={(e) => set({ name: e.target.value })} className={field} />
        </Field>
        <Field label="Kind of item">
          <Segments options={KINDS} value={kind} onChange={(v) => set({ kind: v })} />
        </Field>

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

        <div className="rounded-lg border border-line p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">While equipped</div>
          <p className="mb-2 mt-1 text-[11px] text-faint">
            Leave these on Normal unless the item says otherwise. <Term k="Advantage" />: roll two d20s, keep the higher.{" "}
            <Term k="Disadvantage" />: keep the lower.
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
            className="w-full rounded-md border border-line bg-bg p-2 outline-none focus:border-accent"
          />
        </Field>
        {!library && (
          <Field label="Your notes">
            <input value={d.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} className={field} />
          </Field>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="accent" disabled={!d.name.trim()} onClick={save}>
          {item.id ? "Save" : library ? "Add to campaign" : "Add item"}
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

function Segments<T extends string | number>({ options, value, onChange }: {
  options: { v: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-md border border-line p-0.5">
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          onClick={() => onChange(o.v)}
          className={`flex-1 rounded px-1 py-1 text-[12px] font-medium ${value === o.v ? "bg-raised text-fg" : "text-faint"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
