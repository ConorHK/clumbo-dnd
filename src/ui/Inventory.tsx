import { useState, type ReactNode } from "react";
import type { SheetState } from "../model/reduce";
import type { ArmorType, Item } from "../model/types";
import { uid } from "../model/db";
import { itemSummary, searchCatalog, type ItemTemplate } from "../model/items";
import type { Send } from "./App";
import { Btn, Card, Sheet } from "./kit";

export function Inventory({ s, send }: { s: SheetState; send: Send }) {
  const [name, setName] = useState("");
  const [gold, setGold] = useState("");
  const [editing, setEditing] = useState<Item | null>(null);
  const matches = searchCatalog(name);

  const add = (t: ItemTemplate) => {
    send({ t: "itemAdd", item: { ...t, id: uid(), qty: 1 } });
    setName("");
  };

  const addTyped = () => {
    const n = name.trim();
    if (!n) return;
    const exact = matches.find((m) => m.name.toLowerCase() === n.toLowerCase());
    add(exact ?? { name: n, kind: "gear" });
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

      <Card title="Equipment">
        <div className="border-b border-line p-2">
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
            <Btn onClick={() => setEditing({ id: "", name: name.trim(), qty: 1, kind: "gear" })}>Details</Btn>
          </div>
          {matches.length > 0 && (
            <div className="mt-2 divide-y divide-line rounded-md border border-line">
              {matches.map((m) => (
                <button
                  key={m.name}
                  type="button"
                  onClick={() => add(m)}
                  className="flex w-full items-baseline justify-between gap-3 px-2.5 py-2 text-left hover:bg-raised"
                >
                  <span className="text-[13px] font-medium">{m.name}</span>
                  <span className="truncate text-[11px] text-faint">{itemSummary({ ...m, id: "", qty: 1 })}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="divide-y divide-line">
          {s.items.map((i) => (
            <div key={i.id} className={`flex items-center gap-2 px-3 py-2 ${i.qty === 0 ? "opacity-50" : ""}`}>
              <button
                type="button"
                title={i.equipped ? "Unequip" : "Equip"}
                onClick={() => send({ t: "itemEquip", id: i.id, on: !i.equipped, name: i.name })}
                className={`size-4 shrink-0 rounded border ${i.equipped ? "border-accent bg-accent" : "border-faint"}`}
              />
              <button type="button" onClick={() => setEditing(i)} className="min-w-0 flex-1 text-left">
                <div className="truncate text-[13px]">{i.name}</div>
                {(itemSummary(i) || i.notes) && (
                  <div className="truncate text-[11px] text-faint">{[itemSummary(i), i.notes].filter(Boolean).join(" / ")}</div>
                )}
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
          ))}
        </div>
      </Card>

      {editing && (
        <ItemEditor
          item={editing}
          onClose={() => setEditing(null)}
          onSave={(item) => {
            if (item.id) send({ t: "itemUpdate", item });
            else send({ t: "itemAdd", item: { ...item, id: uid() } });
            setEditing(null);
            setName("");
          }}
        />
      )}
    </div>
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

const field = "h-8 w-full rounded-md border border-line bg-bg px-2 outline-none focus:border-accent";

function ItemEditor({ item, onClose, onSave }: { item: Item; onClose: () => void; onSave: (i: Item) => void }) {
  const [d, setD] = useState<Item>(item);
  const kind = d.kind ?? "gear";
  const armor = d.armor ?? { base: 11, type: "light" as ArmorType };
  const weapon = d.weapon ?? { damage: "1d6", damageType: "slashing" };
  const set = (patch: Partial<Item>) => setD((x) => ({ ...x, ...patch }));

  const save = () => {
    const clean: Item = { ...d, name: d.name.trim() };
    if (kind !== "armor") delete clean.armor;
    else clean.armor = armor;
    if (kind !== "weapon") delete clean.weapon;
    else clean.weapon = weapon;
    if (!clean.bonus) delete clean.bonus;
    onSave(clean);
  };

  return (
    <Sheet open onClose={onClose} title={item.id ? `Edit ${item.name}` : "New item"}>
      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto">
        <Row label="Name">
          <input value={d.name} onChange={(e) => set({ name: e.target.value })} className={field} />
        </Row>
        <Row label="Type">
          <Segments options={KINDS} value={kind} onChange={(v) => set({ kind: v })} />
        </Row>

        {kind === "armor" && (
          <>
            <Row label="Base AC">
              <input
                inputMode="numeric"
                value={armor.base}
                onChange={(e) => set({ armor: { ...armor, base: Number(e.target.value.replace(/\D/g, "")) || 0 } })}
                className={field}
              />
            </Row>
            <Row label="Weight class">
              <Segments options={ARMOR_TYPES} value={armor.type} onChange={(v) => set({ armor: { ...armor, type: v } })} />
            </Row>
            <p className="text-[11px] text-faint">Light adds all your Dexterity. Medium adds up to +2. Heavy adds none.</p>
          </>
        )}

        {kind === "weapon" && (
          <>
            <Row label="Damage">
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
            </Row>
            <Row label="Two-handed">
              <input
                value={weapon.versatile ?? ""}
                onChange={(e) => set({ weapon: { ...weapon, versatile: e.target.value || undefined } })}
                placeholder="Damage when held in two hands, like 1d10"
                className={field}
              />
            </Row>
            <Row label="Range">
              <input
                value={weapon.range ?? ""}
                onChange={(e) => set({ weapon: { ...weapon, range: e.target.value || undefined } })}
                placeholder="5 ft"
                className={field}
              />
            </Row>
            <div className="flex gap-4 text-[13px] text-muted">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={!!weapon.finesse} onChange={(e) => set({ weapon: { ...weapon, finesse: e.target.checked } })} />
                Finesse (uses Dex if higher)
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={!!weapon.ranged} onChange={(e) => set({ weapon: { ...weapon, ranged: e.target.checked } })} />
                Ranged
              </label>
            </div>
          </>
        )}

        <Row label="Magic bonus">
          <Segments
            options={[0, 1, 2, 3].map((n) => ({ v: n, label: n ? `+${n}` : "None" }))}
            value={d.bonus ?? 0}
            onChange={(v) => set({ bonus: v })}
          />
        </Row>
        {kind === "gear" && <p className="text-[11px] text-faint">A magic bonus on gear adds to Armor Class while equipped.</p>}
        <Row label="Notes">
          <input value={d.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} className={field} />
        </Row>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="accent" disabled={!d.name.trim()} onClick={save}>
          {item.id ? "Save" : "Add item"}
        </Btn>
      </div>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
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
