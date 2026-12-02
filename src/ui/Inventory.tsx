import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { SheetState } from "../model/reduce";
import type { Item, ItemTemplate } from "../model/types";
import { db, uid } from "../model/db";
import { CATEGORIES, ITEM_CATALOG, categoryOf, itemSummary, itemTags, matchItem, searchCatalog, type CatalogMatch } from "../model/items";
import type { Send } from "./App";
import { Badge, Btn, Card } from "./kit";
import { Gold, ItemInfo, ItemName, Pill, usePackItems } from "./itemKit";
import { ItemEditor } from "./ItemEditor";

function withDetails(i: Item, t: ItemTemplate): Item {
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
      <Card
        title="Add equipment"
        right={
          <span data-find="stat:gold">
            <Gold gold={s.gold} onChange={(delta) => send({ t: "gold", delta })} />
          </span>
        }
      >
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

function ItemRow({
  i,
  send,
  onEdit,
  suggest,
  onUse,
}: {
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
