import { useState } from "react";
import { uid } from "../model/db";
import { describe } from "../model/reduce";
import { armorClass } from "../model/items";
import type { Campaign, Ev } from "../model/types";
import { Btn, Card, HpBar } from "./kit";
import { href } from "./route";
import { EffectsBar } from "./Effects";
import { SheetProvider } from "./roller";
import { HpEntry } from "./HpEntry";
import { ItemPicker } from "./ItemPicker";
import { useMember, useSendTo } from "./campaignData";

export function DmParty({ campaign }: { campaign: Campaign }) {
  return (
    <Card title="Party" tour="party">
      <div className="divide-y divide-line">
        {campaign.members.map((m) => (
          <DmMember key={m} id={m} campaignId={campaign.id} />
        ))}
      </div>
    </Card>
  );
}

function DmMember({ id, campaignId }: { id: string; campaignId: string }) {
  const m = useMember(id);
  const sendTo = useSendTo();
  const [giving, setGiving] = useState(false);
  const [open, setOpen] = useState(false);
  if (!m) return null;
  const { c, s } = m;
  const send = (ev: Ev) => sendTo(c.id, ev, `${c.name}: ${describe(c, ev, s)}`);
  const conditions = s.effects.map((e) => e.def.name);
  return (
    <SheetProvider value={s}>
      <div className={`px-3 py-2.5 ${open ? "bg-accent/5" : ""}`}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-[14px] font-medium">{c.name}</span>
            <span className="block truncate text-[12px] tabular-nums text-muted">
              {s.hp}/{c.maxHp} hit points{s.temp > 0 && ` +${s.temp} temp`} / Armor Class {armorClass(c, s.items).total}
              {conditions.length > 0 && ` / ${conditions.join(", ")}`}
            </span>
          </button>
          <HpEntry onApply={(t, n) => t !== "temp" && send({ t, n })} />
        </div>
        <div className="mt-1.5">
          <HpBar hp={s.hp} max={c.maxHp} />
        </div>
        {open && (
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <a
                href={href.sheet(c.id)}
                className="inline-flex h-8 items-center border border-line bg-raised px-3 text-[13px] font-medium hover:border-faint"
              >
                Open sheet
              </a>
              <Btn onClick={() => setGiving(true)}>Give item</Btn>
            </div>
            <EffectsBar s={s} send={send} />
          </div>
        )}
      </div>
      {giving && (
        <ItemPicker
          campaignId={campaignId}
          title={`Give an item to ${c.name}`}
          onClose={() => setGiving(false)}
          onPick={(t) => send({ t: "itemAdd", item: { ...t, id: uid(), qty: 1 } })}
        />
      )}
    </SheetProvider>
  );
}
