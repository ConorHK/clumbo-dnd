import { useState } from "react";
import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import type { Send } from "./App";
import { Btn, Card } from "./kit";
import { Term } from "./tips";
import { AddCondition, EffectsBar } from "./Effects";

export function Hp({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const [value, setValue] = useState("");
  const n = Number(value);
  const pct = Math.round((s.hp / c.maxHp) * 100);
  const tone = pct > 50 ? "bg-ok" : pct > 25 ? "bg-warn" : "bg-danger";

  const act = (t: "damage" | "heal" | "temp") => {
    if (!(n > 0)) return;
    send({ t, n });
    setValue("");
  };

  return (
    <Card
      find="stat:hp"
      title={<Term k="Hit Points" />}
      right={
        <span className="flex items-center gap-3">
          <AddCondition s={s} send={send} />
          <span data-find="stat:hitDice" className="text-[11px] text-faint">
            <Term k="Hit Dice" /> {c.level - s.hitDiceUsed}/{c.level}
          </span>
        </span>
      }
    >
      <div className="p-3">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-semibold tabular-nums tracking-tight">{s.hp}</span>
          <span className="text-lg text-faint tabular-nums">/ {c.maxHp}</span>
          {s.temp > 0 && <span className="ml-auto bg-accent/15 px-2 py-0.5 text-[13px] font-medium text-accent">+{s.temp} temp</span>}
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
          <div className={`h-full ${tone} transition-all duration-300`} style={{ width: `${pct}%` }} />
        </div>

        <div className="mt-3 empty:hidden">
          <EffectsBar s={s} send={send} withAdd={false} />
        </div>

        {s.hp === 0 && <DeathSaves s={s} send={send} />}

        <div className="mt-3 flex gap-2">
          <input
            inputMode="numeric"
            placeholder="Amount"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => {
              if (e.key === "Enter") act(e.shiftKey ? "heal" : "damage");
            }}
            className="h-9 w-full min-w-0 border border-line bg-bg px-3 tabular-nums outline-none focus:border-accent"
          />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Btn variant="danger" disabled={!(n > 0)} onClick={() => act("damage")}>
            Damage
          </Btn>
          <Btn variant="ok" disabled={!(n > 0)} onClick={() => act("heal")}>
            Heal
          </Btn>
          <Btn disabled={!(n > 0)} onClick={() => act("temp")}>
            Temp HP
          </Btn>
        </div>
      </div>
    </Card>
  );
}

export function Inspiration({ s, send }: { s: SheetState; send: Send }) {
  return (
    <Card find="stat:inspiration">
      <div className="flex h-10 items-center justify-between px-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
          <Term k="Heroic Inspiration" />
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={s.inspiration}
          aria-label="Heroic Inspiration"
          onClick={() => send({ t: "inspiration", on: !s.inspiration })}
          className={`relative h-5 w-9 rounded-full transition-colors ${s.inspiration ? "bg-accent" : "bg-raised ring-1 ring-line"}`}
        >
          <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${s.inspiration ? "left-[18px]" : "left-0.5"}`} />
        </button>
      </div>
    </Card>
  );
}

function DeathSaves({ s, send }: { s: SheetState; send: Send }) {
  const row = (label: string, count: number, color: string, ok: boolean) => (
    <div className="flex items-center justify-between">
      <span className="text-[13px] text-muted">{label}</span>
      <div className="flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`size-4 rounded-full border ${i < count ? `${color} border-transparent` : "border-faint"}`} />
        ))}
        <Btn variant="ghost" className="ml-1 h-7 px-2" onClick={() => send({ t: "deathSave", ok })}>
          +1
        </Btn>
      </div>
    </div>
  );
  return (
    <div className="mt-3 flex flex-col gap-1 border border-danger/30 bg-danger/5 p-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-danger">
        <Term k="Death Saves" />
      </div>
      {row("Successes", s.death.ok, "bg-ok", true)}
      {row("Failures", s.death.fail, "bg-danger", false)}
    </div>
  );
}
