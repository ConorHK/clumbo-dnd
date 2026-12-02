import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../model/db";
import { searchCatalog, type CatalogMatch } from "../model/items";
import type { ItemTemplate } from "../model/types";
import { Badge, Btn, Sheet } from "./kit";
import { usePackItems } from "./Inventory";

export function ItemPicker({
  campaignId,
  title,
  onPick,
  onClose,
}: {
  campaignId: string;
  title: string;
  onPick: (t: ItemTemplate & { libraryId?: string }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const library = useLiveQuery(() => db.library.toArray(), []) ?? [];
  const mine = library.filter((l) => !l.campaignId || l.campaignId === campaignId);
  const pack = usePackItems(undefined, campaignId);
  const matches: CatalogMatch[] = searchCatalog(name, mine, pack.items);
  const pick = (m: CatalogMatch) => {
    onPick({ ...m.template, ...(m.libraryId && { libraryId: m.libraryId }) });
    setName("");
  };
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="flex gap-2">
        <input
          autoFocus
          placeholder="Item name, like Potion of Healing"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && name.trim() && pick(matches[0] ?? { template: { name: name.trim(), kind: "gear" } })}
          className="h-8 min-w-0 flex-1 border border-line bg-bg px-2 outline-none focus:border-accent"
        />
        <Btn variant="accent" disabled={!name.trim()} onClick={() => pick({ template: { name: name.trim(), kind: "gear" } })}>
          Add
        </Btn>
      </div>
      {matches.length > 0 && (
        <div className="mt-2 divide-y divide-line border border-line">
          {matches.map((m) => (
            <button
              key={`${m.libraryId ?? "srd"}-${m.template.name}`}
              type="button"
              onClick={() => pick(m)}
              className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-raised"
            >
              <span className="text-[13px] font-medium">{m.template.name}</span>
              {m.libraryId && <Badge tone="accent">Campaign</Badge>}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex justify-end">
        <Btn variant="accent" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Sheet>
  );
}
