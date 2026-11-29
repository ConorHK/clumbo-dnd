import { useState } from "react";
import type { SheetState } from "../model/reduce";
import { CATALOG, itemEffects, summarize, type EffectDef, type Mode } from "../model/effects";
import { uid } from "../model/db";
import type { Send } from "./App";
import { Btn, Sheet } from "./kit";
import { useTip } from "./tips";

const EXHAUSTION_TEXT =
  "Each level gives -2 to every d20 roll and -5 ft speed. A long rest removes one level. Level 6 is death.";

export function AddCondition({ s, send }: { s: SheetState; send: Send }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-dashed border-faint px-2.5 py-1 text-[12px] text-muted hover:border-muted hover:text-fg"
      >
        + Condition
      </button>
      <AddEffect open={open} onClose={() => setOpen(false)} s={s} send={send} />
    </>
  );
}

export function EffectsBar({ s, send, withAdd = true }: { s: SheetState; send: Send; withAdd?: boolean }) {
  const tip = useTip();
  const items = itemEffects(s.items);
  if (!withAdd && !s.effects.length && !items.length && !s.exhaustion) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {s.effects.map((e) => (
        <span key={e.id} className="inline-flex items-center rounded-full border border-warn/40 bg-warn/10 text-[12px]">
          <button
            type="button"
            className="py-1 pl-2.5 pr-1 font-medium"
            onPointerDown={(ev) => ev.stopPropagation()}
            onClick={(ev) => tip(ev.currentTarget, e.def.name, `${e.def.text} (${summarize(e.def)})`)}
          >
            {e.def.name}
          </button>
          <button
            type="button"
            aria-label={`Remove ${e.def.name}`}
            className="px-2 py-1 text-muted hover:text-fg"
            onClick={() => send({ t: "effectRemove", id: e.id, name: e.def.name })}
          >
            x
          </button>
        </span>
      ))}
      {items.map((e) => (
        <button
          key={e.id}
          type="button"
          className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[12px] font-medium"
          onPointerDown={(ev) => ev.stopPropagation()}
          onClick={(ev) => tip(ev.currentTarget, e.def.name, `Equipped item. ${summarize(e.def)}. Unequip it to remove.`)}
        >
          {e.def.name}
        </button>
      ))}
      {s.exhaustion > 0 && (
        <span className="inline-flex items-center rounded-full border border-danger/40 bg-danger/10 text-[12px]">
          <button
            type="button"
            className="py-1 pl-2.5 pr-1 font-medium"
            onPointerDown={(ev) => ev.stopPropagation()}
            onClick={(ev) => tip(ev.currentTarget, `Exhaustion ${s.exhaustion}`, EXHAUSTION_TEXT)}
          >
            Exhaustion {s.exhaustion}
          </button>
          <button
            type="button"
            aria-label="Lower exhaustion"
            className="px-2 py-1 text-muted hover:text-fg"
            onClick={() => send({ t: "exhaustion", level: s.exhaustion - 1 })}
          >
            -
          </button>
        </span>
      )}
      {withAdd && <AddCondition s={s} send={send} />}
    </div>
  );
}

function AddEffect({ open, onClose, s, send }: { open: boolean; onClose: () => void; s: SheetState; send: Send }) {
  const active = new Set(s.effects.map((e) => e.def.key));
  const add = (def: EffectDef) => send({ t: "effectAdd", effect: { id: uid(), def } });

  const section = (title: string, group: EffectDef["group"]) => (
    <div className="mb-4">
      <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</h4>
      <div className="divide-y divide-line rounded-lg border border-line">
        {CATALOG.filter((d) => d.group === group).map((d) => (
          <div key={d.key} className="flex items-center gap-3 px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">{d.name}</div>
              <div className="text-[11px] text-faint">{summarize(d)}</div>
            </div>
            <Btn className="h-7" disabled={active.has(d.key)} onClick={() => add(d)}>
              {active.has(d.key) ? "Active" : "Add"}
            </Btn>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Conditions and effects">
      <div className="-mx-1 max-h-[65vh] overflow-y-auto px-1">
        {section("Conditions", "condition")}
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-line px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium">Exhaustion</div>
            <div className="text-[11px] text-faint">-2 to d20 rolls and -5 ft speed per level</div>
          </div>
          <Btn className="h-7 w-7 px-0" disabled={s.exhaustion === 0} onClick={() => send({ t: "exhaustion", level: s.exhaustion - 1 })}>
            -
          </Btn>
          <span className="w-4 text-center text-[13px] tabular-nums">{s.exhaustion}</span>
          <Btn className="h-7 w-7 px-0" disabled={s.exhaustion === 6} onClick={() => send({ t: "exhaustion", level: s.exhaustion + 1 })}>
            +
          </Btn>
        </div>
        {section("Spells and actions", "effect")}
        <Custom onAdd={add} />
      </div>
      <div className="mt-3 flex justify-end">
        <Btn variant="accent" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Sheet>
  );
}

export type Choice = Mode | "none";

function Custom({ onAdd }: { onAdd: (d: EffectDef) => void }) {
  const [name, setName] = useState("");
  const [attack, setAttack] = useState<Choice>("none");
  const [check, setCheck] = useState<Choice>("none");
  const [save, setSave] = useState<Choice>("none");
  const [speedZero, setSpeedZero] = useState(false);

  const create = () => {
    const n = name.trim();
    if (!n) return;
    onAdd({
      key: `custom-${uid()}`,
      name: n,
      group: "custom",
      text: "Custom effect.",
      ...(attack !== "none" && { attack }),
      ...(check !== "none" && { check }),
      ...(save !== "none" && { save }),
      ...(speedZero && { speedZero }),
    });
    setName("");
    setAttack("none");
    setCheck("none");
    setSave("none");
    setSpeedZero(false);
  };

  return (
    <div>
      <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Custom</h4>
      <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
        <input
          placeholder="Name, like Confused"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-8 rounded-md border border-line bg-bg px-2 outline-none focus:border-accent"
        />
        <Choose label="Attacks" value={attack} onChange={setAttack} />
        <Choose label="Ability checks" value={check} onChange={setCheck} />
        <Choose label="Saving throws" value={save} onChange={setSave} />
        <label className="flex items-center gap-2 text-[13px] text-muted">
          <input type="checkbox" checked={speedZero} onChange={(e) => setSpeedZero(e.target.checked)} />
          Speed 0
        </label>
        <Btn variant="accent" disabled={!name.trim()} onClick={create}>
          Add custom effect
        </Btn>
      </div>
    </div>
  );
}

const OPTIONS: { v: Choice; label: string }[] = [
  { v: "none", label: "Normal" },
  { v: "adv", label: "Advantage" },
  { v: "dis", label: "Disadvantage" },
];

export function Choose({ label, value, onChange }: { label: string; value: Choice; onChange: (v: Choice) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-[12px] text-muted">{label}</span>
      <div className="flex flex-1 rounded-md border border-line p-0.5">
        {OPTIONS.map((o) => (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            className={`flex-1 rounded px-1 py-1 text-[11px] font-medium ${
              value === o.v ? (o.v === "adv" ? "bg-ok/15 text-ok" : o.v === "dis" ? "bg-danger/15 text-danger" : "bg-raised text-fg") : "text-faint"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
