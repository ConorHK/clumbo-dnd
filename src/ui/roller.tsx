import { createContext, useContext } from "react";
import type { Ability, Skill } from "../model/types";
import type { SheetState } from "../model/reduce";
import { d20Mods, itemEffects, modeOf, type ActiveEffect, type RollKind } from "../model/effects";
import { rollD20, sign } from "../model/rules";
import { Badge } from "./kit";
import { useRoll, useShowRoll, useToast } from "./toast";
import { sumParts, useAppRolls } from "./dicePref";

const SheetCtx = createContext<SheetState | null>(null);

export const SheetProvider = SheetCtx.Provider;

function useSheet() {
  const s = useContext(SheetCtx);
  if (!s) throw new Error("useSheet needs a SheetProvider");
  return s;
}

export const allEffects = (s: SheetState): ActiveEffect[] => [...s.effects, ...itemEffects(s.items)];

export function useMods(kind: RollKind, ability?: Ability, skill?: Skill) {
  const s = useSheet();
  return d20Mods(allEffects(s), s.exhaustion, kind, ability, skill);
}

export function useD20() {
  const s = useSheet();
  const showRoll = useShowRoll();
  const toast = useToast();
  const appRolls = useAppRolls();
  return (label: string, bonus: number, kind: RollKind, ability?: Ability, skill?: Skill) => {
    const m = d20Mods(allEffects(s), s.exhaustion, kind, ability, skill);
    if (m.autoFail.length) {
      toast({ text: `${label}: automatic fail`, detail: m.autoFail.join(", ") });
      return;
    }
    const mode = modeOf(m);
    if (!appRolls) {
      const d20 = mode === "adv" ? "2d20 (keep higher)" : mode === "dis" ? "2d20 (keep lower)" : "1d20";
      const extra = m.dice.map((d) => (d.expr.startsWith("-") ? ` - ${d.expr.slice(1)}` : ` + ${d.expr}`)).join("");
      toast({
        text: label,
        hint: {
          roll: `Roll ${d20}${extra}`,
          add: bonus + m.flat,
          sides: 20,
          mode,
          why: mode ? (mode === "adv" ? m.adv : m.dis).join(", ") : undefined,
        },
        ms: 8000,
      });
      return;
    }
    const notes: string[] = [];
    if (mode === "adv") notes.push(`Advantage from ${m.adv.join(", ")}`);
    if (mode === "dis") notes.push(`Disadvantage from ${m.dis.join(", ")}`);
    if (m.adv.length && m.dis.length) notes.push("Advantage and disadvantage cancel");
    for (const d of m.dice) notes.push(`${d.source} ${d.expr.startsWith("-") ? d.expr : `+${d.expr}`}`);
    for (const f of m.flatParts) notes.push(`${f.source} ${sign(f.n)}`);
    showRoll(label, rollD20(bonus + m.flat, mode, m.dice.map((d) => d.expr)), notes);
  };
}

// Rolls damage dice in the app, or tells the player what to roll with their own dice.
export function useDamage() {
  const roll = useRoll();
  const toast = useToast();
  const appRolls = useAppRolls();
  return (label: string, expr: string, type?: string) => {
    const kind = type ? `${type.charAt(0).toUpperCase()}${type.slice(1)} damage` : undefined;
    if (appRolls) {
      roll(kind ? `${label} (${type})` : label, expr);
      return;
    }
    const sum = sumParts([expr]);
    toast({
      text: label,
      detail: kind,
      hint: { roll: sum.dice ? `Roll ${sum.dice}` : `Deal ${sum.flat}`, add: sum.dice ? sum.flat : 0, sides: sum.sides },
      ms: 8000,
    });
  };
}

export function ModeTags({ kind, ability, skill }: { kind: RollKind; ability?: Ability; skill?: Skill }) {
  const m = useMods(kind, ability, skill);
  const mode = modeOf(m);
  if (m.autoFail.length) return <Badge tone="danger">Fail</Badge>;
  return (
    <>
      {mode && <Badge tone={mode === "adv" ? "ok" : "danger"}>{mode === "adv" ? "Adv" : "Dis"}</Badge>}
      {m.dice.map((d) => (
        <Badge key={d.source} tone="accent">
          {d.expr.startsWith("-") ? d.expr : `+${d.expr}`}
        </Badge>
      ))}
    </>
  );
}
