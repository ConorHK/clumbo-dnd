import { useState } from "react";
import type { Character, Spell } from "../model/types";
import type { SheetState } from "../model/reduce";
import { abilityName, sign, spellAttack, spellDc } from "../model/rules";
import type { Send } from "./App";
import { Badge, Btn, Card, Pips } from "./kit";
import { Term } from "./tips";

const levelName = (l: number) => (l === 0 ? "Cantrips" : `Level ${l}`);

export function Spells({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const levels = [...new Set(c.spells.map((x) => x.level))].sort((a, b) => a - b);
  return (
    <div className="flex flex-col gap-4">
      {levels.map((l) => {
        const total = c.slots[l - 1] ?? 0;
        const used = s.slotsUsed[l - 1] ?? 0;
        return (
          <Card
            key={l}
            title={<Term k={l === 0 ? "Cantrips" : "Spell Slots"}>{levelName(l)}</Term>}
            right={
              l > 0 && total > 0 ? (
                <Pips
                  total={total}
                  used={used}
                  onUse={() => send({ t: "slot", level: l, delta: 1 })}
                  onRestore={() => send({ t: "slot", level: l, delta: -1 })}
                />
              ) : undefined
            }
          >
            <div className="divide-y divide-line">
              {c.spells
                .filter((x) => x.level === l)
                .map((sp) => (
                  <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
                ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function firstFreeSlot(c: Character, s: SheetState, level: number) {
  for (let l = level; l <= c.slots.length; l++) {
    if ((c.slots[l - 1] ?? 0) - (s.slotsUsed[l - 1] ?? 0) > 0) return l;
  }
  return null;
}

export function SpellRow({ c, s, sp, send }: { c: Character; s: SheetState; sp: Spell; send: Send }) {
  const [open, setOpen] = useState(false);
  const slot = sp.level > 0 ? firstFreeSlot(c, s, sp.level) : null;
  const free = sp.freeCast ? c.resources.find((r) => r.id === sp.freeCast) : undefined;
  const freeLeft = free ? free.max - (s.resUsed[free.id] ?? 0) : 0;
  const hit = sp.attack
    ? `${sign(spellAttack(c) ?? 0)} to hit`
    : sp.save
      ? `DC ${spellDc(c)} ${abilityName(sp.save)} save`
      : null;

  return (
    <div className="px-3 py-2.5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] font-medium">{sp.name}</span>
            {sp.concentration && <Badge tone="warn">
                <Term k="Concentration" />
              </Badge>}
            {sp.ritual && <Badge>
                <Term k="Ritual" />
              </Badge>}
            {s.concentration === sp.id && <Badge tone="accent">Active</Badge>}
          </div>
          <div className="truncate text-[11px] text-faint">
            {sp.castingTime} / {sp.range}
            {hit && ` / ${hit}`}
            {sp.damage && ` / ${sp.damage}`}
          </div>
        </button>
        {free && freeLeft > 0 && (
          <Btn variant="ghost" onClick={() => send({ t: "cast", spellId: sp.id, slot: null, free: free.id })}>
            Free {freeLeft}/{free.max}
          </Btn>
        )}
        {sp.level === 0 ? (
          <Btn onClick={() => send({ t: "cast", spellId: sp.id, slot: null })}>Cast</Btn>
        ) : (
          <Btn disabled={slot === null} onClick={() => slot && send({ t: "cast", spellId: sp.id, slot })}>
            {slot && slot > sp.level ? `Cast L${slot}` : "Cast"}
          </Btn>
        )}
      </div>
      {open && (
        <div className="mt-2 rounded-md bg-raised p-2.5 text-[13px] leading-relaxed text-muted">
          <div className="mb-1 text-[11px] text-faint">
            {sp.school} / {sp.components} / {sp.duration}
          </div>
          {sp.description}
        </div>
      )}
    </div>
  );
}
