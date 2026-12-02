import { useState } from "react";
import type { Item, ItemTemplate } from "../model/types";
import { baseOf } from "../model/items";
import type { Tag } from "../model/effects";
import { Btn } from "./kit";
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
      <Btn variant="danger" className="h-7 px-2 text-[12px]" disabled={!(n > 0) || n > gold} onClick={() => apply(-1)}>
        Spend
      </Btn>
      <Btn variant="ghost" className="h-7 w-7 px-0 text-faint" title="Close" onClick={() => setOpen(false)}>
        x
      </Btn>
    </span>
  );
}

export function usePackItems(charId?: string, campaignId?: string) {
  const packs = useCampaignPacks(charId, campaignId) ?? [];
  const from = new Map<ItemTemplate, string>();
  for (const p of packs) for (const t of p.items ?? []) from.set(t, p.name);
  return { items: [...from.keys()], from };
}

export function ItemInfo({
  i,
  onEdit,
  suggest,
  onUse,
}: {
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
  return <span className={`px-1.5 py-0.5 text-[11px] font-medium ${pillTones[tag.tone]} ${dim ? "opacity-60" : ""}`}>{tag.text}</span>;
}
