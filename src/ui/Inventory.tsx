import { useState } from "react";
import type { SheetState } from "../model/reduce";
import { uid } from "../model/db";
import type { Send } from "./App";
import { Btn, Card } from "./kit";

export function Inventory({ s, send }: { s: SheetState; send: Send }) {
  const [name, setName] = useState("");
  const [gold, setGold] = useState("");
  const weight = s.items.reduce((w, i) => w + (i.weight ?? 0) * i.qty, 0);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    send({ t: "itemAdd", item: { id: uid(), name: n, qty: 1 } });
    setName("");
  };

  const changeGold = (sign: 1 | -1) => {
    const n = Number(gold);
    if (!(n > 0)) return;
    send({ t: "gold", delta: sign * n });
    setGold("");
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="Currency" right={<span className="text-[11px] text-faint">{weight} lb carried</span>}>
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
        <div className="flex gap-2 border-b border-line p-2">
          <input
            placeholder="Add item"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            className="h-8 min-w-0 flex-1 rounded-md border border-line bg-bg px-2 outline-none focus:border-accent"
          />
          <Btn variant="accent" disabled={!name.trim()} onClick={add}>
            Add
          </Btn>
        </div>
        <div className="divide-y divide-line">
          {s.items.map((i) => (
            <div key={i.id} className={`flex items-center gap-2 px-3 py-2 ${i.qty === 0 ? "opacity-50" : ""}`}>
              <button
                type="button"
                title={i.equipped ? "Unequip" : "Equip"}
                onClick={() => send({ t: "itemEquip", id: i.id, on: !i.equipped })}
                className={`size-4 shrink-0 rounded border ${i.equipped ? "border-accent bg-accent" : "border-faint"}`}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px]">{i.name}</div>
                {(i.notes || i.weight) && (
                  <div className="truncate text-[11px] text-faint">
                    {i.weight ? `${i.weight} lb` : ""}
                    {i.weight && i.notes ? " / " : ""}
                    {i.notes}
                  </div>
                )}
              </div>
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
    </div>
  );
}
