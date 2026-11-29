import { useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { SheetState } from "../model/reduce";
import type { Ability, ArmorType, Item, ItemTemplate, Skill } from "../model/types";
import { ABILITIES, SKILLS } from "../model/rules";
import { db, uid } from "../model/db";
import { CATEGORIES, ITEM_CATALOG, baseItems, baseOf, categoryOf, itemSummary, itemTags, matchItem, searchCatalog, type CatalogMatch } from "../model/items";
import type { EffectDef, Tag } from "../model/effects";
import type { Send } from "./App";
import { Badge, Btn, Card, Sheet } from "./kit";
import { Choose, type Choice } from "./Effects";
import { Term } from "./tips";
import { useCampaignPacks } from "./packs";


export function Gold({ gold, onChange }: { gold: number; onChange: (delta: number) => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const n = Number(amount);
  const apply = (sign: 1 | -1) => {
    if (!(n > 0)) return;
    onChange(sign * n);
    setAmount("");
    setOpen(false);
  };
  if (!open) {
    return (
      <button
        type="button"
        title="Add or spend gold"
        onClick={() => setOpen(true)}
        className="border border-line bg-raised px-2 py-0.5 text-[12px] font-semibold tabular-nums hover:border-faint"
      >
        {gold} gp
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1">
      <input
        autoFocus
        inputMode="numeric"
        placeholder={`${gold} gp`}
        aria-label="Gold amount"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") apply(1);
          if (e.key === "Escape") setOpen(false);
        }}
        className="h-7 w-16 border border-line bg-bg px-1.5 text-[12px] tabular-nums outline-none focus:border-accent"
      />
      <Btn variant="ok" className="h-7 px-2 text-[12px]" disabled={!(n > 0)} onClick={() => apply(1)}>
        Add
      </Btn>
      <Btn variant="danger" className="h-7 px-2 text-[12px]" disabled={!(n > 0)} onClick={() => apply(-1)}>
        Spend
      </Btn>
      <Btn variant="ghost" className="h-7 w-7 px-0 text-faint" title="Close" onClick={() => setOpen(false)}>
        x
      </Btn>
    </span>
  );
}

// Rules items the character's packs know, with the pack each came from.
export function usePackItems(charId?: string, campaignId?: string) {
  const packs = useCampaignPacks(charId, campaignId) ?? [];
  const from = new Map<ItemTemplate, string>();
  for (const p of packs) for (const t of p.items ?? []) from.set(t, p.name);
  return { items: [...from.keys()], from };
}

// Copies a rules item's details onto an item the player typed by hand, keeping their name and count.
export function withDetails(i: Item, t: ItemTemplate): Item {
  const next: Item = { ...i };
  if (!i.description && t.description) next.description = t.description;
  if (t.effect && !i.effect) next.effect = { ...structuredClone(t.effect), name: i.name };
  if (t.bonus && !i.bonus) next.bonus = t.bonus;
  if (t.kind && t.kind !== "gear" && (!i.kind || i.kind === "gear")) {
    next.kind = t.kind;
    if (t.weapon) next.weapon = { ...t.weapon };
    if (t.armor) next.armor = { ...t.armor };
    if (t.base) next.base = t.base;
  }
  return next;
}

export function Inventory({ s, send, charId }: { s: SheetState; send: Send; charId?: string }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Item | null>(null);
  const library = useLiveQuery(() => db.library.toArray(), []) ?? [];
  const pack = usePackItems(charId);
  const matches = searchCatalog(name, library, pack.items);
  // An item gets a suggestion when a rules item would give it a missing type or missing details.
  const suggestFor = (i: Item) => {
    const t = matchItem(i.name, [...pack.items, ...ITEM_CATALOG]);
    if (!t) return undefined;
    const kind = !!t.kind && t.kind !== "gear" && (!i.kind || i.kind === "gear");
    const text = !i.description && !i.effect && !!(t.description || t.effect);
    return kind || text ? { t, from: pack.from.get(t) ?? "the basic rules" } : undefined;
  };
  const fixable = s.items.map((i) => ({ i, sug: suggestFor(i) })).filter((x) => !!x.sug);
  const fixAll = () => {
    for (const { i, sug } of fixable) send({ t: "itemUpdate", item: withDetails(i, sug!.t) });
  };

  const add = (m: CatalogMatch) => {
    const srd = !m.libraryId && (m.template.kind === "weapon" || m.template.kind === "armor");
    setEditing({
      ...structuredClone(m.template),
      id: "",
      qty: 1,
      ...(srd && { base: m.template.name }),
      ...(m.libraryId && { libraryId: m.libraryId }),
    });
  };

  const addTyped = () => {
    const n = name.trim();
    const exact = matches.find((m) => m.template.name.toLowerCase() === n.toLowerCase());
    add(exact ?? { template: { name: n, kind: "gear" } });
  };

  return (
    <div className="flex flex-col gap-4">
      {fixable.length > 0 && (
        <div className="flex flex-col gap-2 border border-accent/40 bg-accent/10 px-3 py-2">
          <p className="text-[13px]">
            {fixable.length === 1 ? "This item matches the rules but is missing details:" : "These items match the rules but are missing details:"}
          </p>
          <ul className="text-[12px] text-muted">
            {fixable.map(({ i, sug }) => (
              <li key={i.id}>
                {i.name}
                {sug!.t.name.toLowerCase() !== i.name.toLowerCase() && ` (${sug!.t.name})`}, from {sug!.from}
              </li>
            ))}
          </ul>
          <Btn variant="accent" className="self-start" onClick={fixAll}>
            {fixable.length === 1 ? "Fill it in" : `Fill in all ${fixable.length}`}
          </Btn>
        </div>
      )}
      <Card title="Add equipment" right={<span data-find="stat:gold"><Gold gold={s.gold} onChange={(delta) => send({ t: "gold", delta })} /></span>}>
        <div className="p-2">
          <div className="flex gap-2">
            <input
              placeholder="Add item, like Breastplate"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTyped()}
              className="h-8 min-w-0 flex-1 border border-line bg-bg px-2 outline-none focus:border-accent"
            />
            <Btn variant="accent" onClick={addTyped}>
              Add
            </Btn>
          </div>
          {matches.length > 0 && (
            <div className="mt-2 divide-y divide-line border border-line">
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
                <ItemRow
                  key={i.id}
                  i={i}
                  send={send}
                  onEdit={() => setEditing(i)}
                  suggest={suggestFor(i)}
                  onUse={(t) => send({ t: "itemUpdate", item: withDetails(i, t) })}
                />
              ))}
            </div>
          </Card>
        );
      })}

      {editing && (
        <ItemEditor
          item={editing}
          onClose={() => setEditing(null)}
          onSave={(item) => {
            if (item.id) {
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

function ItemRow({ i, send, onEdit, suggest, onUse }: {
  i: Item;
  send: Send;
  onEdit: () => void;
  suggest?: { t: ItemTemplate; from: string };
  onUse: (t: ItemTemplate) => void;
}) {
  const tags = itemTags(i);
  const [open, setOpen] = useState(false);
  return (
    <div data-find={`item:${i.id}`} className="px-3 py-2">
    <div className={`flex items-center gap-2 ${i.qty === 0 ? "opacity-50" : ""}`}>
      <button
        type="button"
        title={i.equipped ? "Unequip" : "Equip"}
        onClick={() => send({ t: "itemEquip", id: i.id, on: !i.equipped, name: i.name })}
        className={`size-4 shrink-0 border ${i.equipped ? "border-accent bg-accent" : "border-faint"}`}
      />
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="min-w-0 flex-1 text-left">
        <ItemName i={i} />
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
    {open && (
      <div className="pl-6">
        <ItemInfo i={i} onEdit={onEdit} suggest={suggest} onUse={onUse} />
      </div>
    )}
    </div>
  );
}

// An item's details, shown under its row when the row is tapped, like spells.
export function ItemInfo({ i, onEdit, suggest, onUse }: {
  i: Item;
  onEdit: () => void;
  suggest?: { t: ItemTemplate; from: string };
  onUse?: (t: ItemTemplate) => void;
}) {
  const base = baseOf(i);
  return (
    <div className="flex flex-col gap-2 pt-2">
        {suggest && onUse && (
          <div className="flex flex-col gap-2 border border-accent/40 bg-accent/10 px-3 py-2">
            <p className="text-[13px]">
              Is this <b className="font-semibold">{suggest.t.name}</b> from {suggest.from}?
            </p>
            {suggest.t.description && <p className="text-[12px] text-muted">{suggest.t.description}</p>}
            <Btn variant="accent" className="self-start" onClick={() => onUse(suggest.t)}>
              Use its details
            </Btn>
          </div>
        )}
        {base && <p className="text-[12px] text-muted">{base}</p>}
        {i.description ? (
          <p className="whitespace-pre-wrap text-[13px]">{i.description}</p>
        ) : (
          !suggest && <p className="text-[12px] text-muted">No description. Tap Edit to add one.</p>
        )}
        {i.notes && <p className="text-[12px] text-muted">{i.notes}</p>}
        <Btn className="h-7 self-start" onClick={onEdit}>
          Edit
        </Btn>
    </div>
  );
}

export function ItemName({ i }: { i: ItemTemplate }) {
  const base = baseOf(i);
  return (
    <div className="truncate text-[13px] font-medium">
      {i.name}
      {base && <span className="font-normal text-faint"> / {base}</span>}
    </div>
  );
}

const pillTones = {
  accent: "bg-accent/12 text-accent",
  ok: "bg-ok/12 text-ok",
  danger: "bg-danger/12 text-danger",
  muted: "bg-raised text-muted",
};

export function Pill({ tag, dim }: { tag: Tag; dim?: boolean }) {
  return (
    <span className={`px-1.5 py-0.5 text-[11px] font-medium ${pillTones[tag.tone]} ${dim ? "opacity-60" : ""}`}>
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

const field = "h-8 w-full border border-line bg-bg px-2 outline-none focus:border-accent";

export function ItemEditor({ item, onClose, onSave, heading, saveLabel }: {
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

function Segments<T extends string | number>({ options, value, onChange }: {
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
