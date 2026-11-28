import { useState, useSyncExternalStore } from "react";
import { syncStore } from "../model/sync";
import { applyTheme, loadTheme, nextTheme } from "./theme";
import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import { abilityMod, d20, initiative, profBonus, roll, sign, spellAttack, spellDc } from "../model/rules";
import type { Send } from "./App";
import { Btn, Sheet } from "./kit";
import { useToast } from "./toast";

export function Header({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const toast = useToast();
  const [rest, setRest] = useState<"short" | "long" | null>(null);
  const conc = c.spells.find((x) => x.id === s.concentration);
  const dc = spellDc(c);
  const atk = spellAttack(c);

  const rollInit = () => {
    const r = d20(initiative(c));
    toast({ text: `Initiative: ${r.total}`, detail: `d20 ${r.rolls[0]} ${sign(initiative(c))}` });
  };

  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight">{c.name}</h1>
          <p className="text-[13px] text-muted">
            {c.race} {c.className} {c.level}
            {c.subclass && <span className="text-faint"> / {c.subclass}</span>}
          </p>
          <SyncDot />
        </div>
        <div className="flex shrink-0 gap-2">
          <Btn onClick={() => setRest("short")}>Short rest</Btn>
          <Btn onClick={() => setRest("long")}>Long rest</Btn>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Stat label="Armor Class" value={c.ac} />
        <Stat label="Initiative" value={sign(initiative(c))} onClick={rollInit} />
        <Stat label="Speed" value={`${c.speed} ft`} hint={c.otherSpeeds.join(", ")} />
        <Stat label="Proficiency Bonus" value={sign(profBonus(c.level))} />
        {dc !== null && <Stat label="Spell Save DC" value={dc} />}
        {atk !== null && <Stat label="Spell Attack Bonus" value={sign(atk)} />}
      </div>

      {conc && (
        <div className="flex items-center justify-between rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[13px]">
          <span>
            Concentrating on <b className="font-semibold">{conc.name}</b>
          </span>
          <Btn variant="ghost" className="h-7" onClick={() => send({ t: "drop" })}>
            Drop
          </Btn>
        </div>
      )}

      <ShortRest c={c} s={s} open={rest === "short"} onClose={() => setRest(null)} send={send} />
      <Sheet open={rest === "long"} onClose={() => setRest(null)} title="Long rest">
        <p className="mb-4 text-[13px] text-muted">
          Restores HP, spell slots and resources, and regains {Math.max(1, Math.floor(c.level / 2))} hit dice.
        </p>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setRest(null)}>
            Cancel
          </Btn>
          <Btn
            variant="accent"
            onClick={() => {
              send({ t: "longRest" });
              setRest(null);
            }}
          >
            Take long rest
          </Btn>
        </div>
      </Sheet>
    </header>
  );
}

const syncLook = {
  synced: { dot: "bg-ok", label: "Synced" },
  syncing: { dot: "bg-warn animate-pulse", label: "Syncing" },
  offline: { dot: "bg-danger", label: "Offline, saved on device" },
};

const themeLabel = { system: "Auto theme", light: "Light", dark: "Dark" };

function SyncDot() {
  const status = useSyncExternalStore(syncStore.subscribe, syncStore.get);
  const [theme, setTheme] = useState(loadTheme);
  const look = syncLook[status];
  return (
    <div className="mt-1 flex items-center gap-3 text-[11px] text-faint">
      <span className="flex items-center gap-1.5">
        <span className={`size-1.5 rounded-full ${look.dot}`} />
        {look.label}
      </span>
      <button
        type="button"
        className="hover:text-fg"
        onClick={() => {
          const t = nextTheme(theme);
          applyTheme(t);
          setTheme(t);
        }}
      >
        {themeLabel[theme]}
      </button>
    </div>
  );
}

function Stat({ label, value, hint, onClick }: { label: string; value: string | number; hint?: string; onClick?: () => void }) {
  const body = (
    <>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {hint && <div className="truncate text-[10px] text-faint">{hint}</div>}
    </>
  );
  const cls = "flex flex-col justify-start rounded-lg border border-line bg-panel px-3 py-2 text-left";
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} hover:border-faint`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function ShortRest({ c, s, open, onClose, send }: {
  c: Character;
  s: SheetState;
  open: boolean;
  onClose: () => void;
  send: Send;
}) {
  const left = c.level - s.hitDiceUsed;
  const [dice, setDice] = useState(0);
  const [healed, setHealed] = useState("");
  const con = abilityMod(c, "con");

  const doRoll = () => {
    let total = 0;
    for (let i = 0; i < dice; i++) total += Math.max(0, roll(`1d${c.hitDie}`).total + con);
    setHealed(String(total));
  };

  const finish = () => {
    send({ t: "shortRest", spent: dice, healed: Number(healed) || 0 });
    setDice(0);
    setHealed("");
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Short rest">
      <p className="mb-3 text-[13px] text-muted">
        Hit dice left: {left} of {c.level} (d{c.hitDie} {sign(con)} each)
      </p>
      <div className="mb-3 flex items-center gap-2">
        <Btn onClick={() => setDice(Math.max(0, dice - 1))}>-</Btn>
        <span className="w-16 text-center tabular-nums">{dice} dice</span>
        <Btn onClick={() => setDice(Math.min(left, dice + 1))}>+</Btn>
        <Btn variant="ghost" disabled={dice === 0} onClick={doRoll}>
          Roll
        </Btn>
      </div>
      <input
        inputMode="numeric"
        placeholder="HP regained"
        value={healed}
        onChange={(e) => setHealed(e.target.value.replace(/\D/g, ""))}
        className="mb-4 h-10 w-full rounded-md border border-line bg-bg px-3 outline-none focus:border-accent"
      />
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="accent" onClick={finish}>
          Take short rest
        </Btn>
      </div>
    </Sheet>
  );
}
