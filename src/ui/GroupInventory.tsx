import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, push, uid, undo } from "../model/db";
import { scheduleSync } from "../model/sync";
import { itemTags } from "../model/items";
import type { Campaign, Character, Ev, Item } from "../model/types";
import { Btn, Card } from "./kit";
import { useToast } from "./toast";
import { ItemEditor } from "./ItemEditor";
import { Gold, ItemInfo, ItemName, Pill } from "./itemKit";
import { ItemPicker } from "./ItemPicker";
import { useParty, useSendTo } from "./campaignData";

export function GroupInventory({ campaign }: { campaign: Campaign }) {
  const party = useParty(campaign.id);
  const sendTo = useSendTo();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const characters = (useLiveQuery(() => db.characters.bulkGet(campaign.members), [campaign.members]) ?? []).filter((c) => !c?.deleted);
  const members = characters.filter((c): c is Character => !!c);

  const give = async (item: Item, to: Character) => {
    const taken: Ev = item.qty > 1 ? { t: "itemQty", id: item.id, qty: item.qty - 1 } : { t: "itemRemove", id: item.id };
    const given: Ev = { t: "itemAdd", item: { ...item, id: uid(), qty: 1, equipped: false } };
    const ids = await Promise.all([push(campaign.id, taken), push(to.id, given)]);
    scheduleSync();
    toast({
      text: `Gave ${item.name} to ${to.name}`,
      undo: () => Promise.all(ids.map((id) => undo(id))).then(() => scheduleSync()),
    });
  };

  const changeGold = (delta: number) =>
    sendTo(campaign.id, { t: "gold", delta }, delta > 0 ? `Party gained ${delta} gp` : `Party spent ${-delta} gp`);

  return (
    <Card
      title="Group inventory"
      right={
        <span className="flex items-center gap-1">
          <Gold gold={party.gold} onChange={changeGold} />
          <Btn variant="ghost" className="h-7 text-accent" onClick={() => setAdding(true)}>
            Add item
          </Btn>
        </span>
      }
    >
      <div className="divide-y divide-line">
        {party.items.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {party.items.map((i) => (
          <div key={i.id} className="px-3 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-expanded={openRow === i.id}
                onClick={() => setOpenRow(openRow === i.id ? null : i.id)}
                className="min-w-0 flex-1 text-left"
              >
                <ItemName i={i} />
                {itemTags(i).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {itemTags(i).map((t) => (
                      <Pill key={t.text} tag={t} />
                    ))}
                  </div>
                )}
                {openRow !== i.id && i.description && <div className="mt-0.5 truncate text-[11px] text-faint">{i.description}</div>}
                {openRow !== i.id && i.notes && <div className="mt-0.5 truncate text-[11px] text-faint">{i.notes}</div>}
              </button>
              <div className="flex items-center">
                <Btn
                  variant="ghost"
                  className="h-7 w-7 px-0"
                  title="One less"
                  disabled={i.qty <= 0}
                  onClick={() => sendTo(campaign.id, { t: "itemQty", id: i.id, qty: i.qty - 1 }, `${i.name}: ${i.qty - 1}`)}
                >
                  -
                </Btn>
                <span className="w-7 text-center text-[13px] tabular-nums">{i.qty}</span>
                <Btn
                  variant="ghost"
                  className="h-7 w-7 px-0"
                  title="One more"
                  onClick={() => sendTo(campaign.id, { t: "itemQty", id: i.id, qty: i.qty + 1 }, `${i.name}: ${i.qty + 1}`)}
                >
                  +
                </Btn>
              </div>
              {members.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    const to = members.find((m) => m.id === e.target.value);
                    if (to) give(i, to);
                  }}
                  className="h-8 w-24 border border-line bg-bg px-1 text-[12px] outline-none"
                >
                  <option value="">Give to</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}
              <Btn
                variant="ghost"
                className="h-7 w-7 px-0 text-faint"
                title="Remove"
                onClick={() => sendTo(campaign.id, { t: "itemRemove", id: i.id }, `Removed ${i.name}`)}
              >
                x
              </Btn>
            </div>
            {openRow === i.id && <ItemInfo i={i} onEdit={() => setEditing(i)} />}
          </div>
        ))}
      </div>
      {editing && (
        <ItemEditor
          item={editing}
          onClose={() => setEditing(null)}
          onSave={(item) => {
            sendTo(campaign.id, { t: "itemUpdate", item }, `Saved ${item.name}`);
            setEditing(null);
          }}
        />
      )}
      {adding && (
        <ItemPicker
          campaignId={campaign.id}
          title="Add to group inventory"
          onClose={() => setAdding(false)}
          onPick={(t) => sendTo(campaign.id, { t: "itemAdd", item: { ...t, id: uid(), qty: 1 } }, `Added ${t.name} to the group`)}
        />
      )}
    </Card>
  );
}
