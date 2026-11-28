import { createContext, useContext } from "react";
import type { Ability } from "../model/types";
import type { SheetState } from "../model/reduce";
import { d20Mods, modeOf, type RollKind } from "../model/effects";
import { rollD20, sign } from "../model/rules";
import { Badge } from "./kit";
import { useShowRoll, useToast } from "./toast";

const SheetCtx = createContext<SheetState | null>(null);

export const SheetProvider = SheetCtx.Provider;

function useSheet() {
  const s = useContext(SheetCtx);
  if (!s) throw new Error("useSheet needs a SheetProvider");
  return s;
}

export function useMods(kind: RollKind, ability?: Ability) {
  const s = useSheet();
  return d20Mods(s.effects, s.exhaustion, kind, ability);
}

export function useD20() {
  const s = useSheet();
  const showRoll = useShowRoll();
  const toast = useToast();
  return (label: string, bonus: number, kind: RollKind, ability?: Ability) => {
    const m = d20Mods(s.effects, s.exhaustion, kind, ability);
    if (m.autoFail.length) {
      toast({ text: `${label}: automatic fail`, detail: m.autoFail.join(", ") });
      return;
    }
    const mode = modeOf(m);
    const notes: string[] = [];
    if (mode === "adv") notes.push(`Advantage from ${m.adv.join(", ")}`);
    if (mode === "dis") notes.push(`Disadvantage from ${m.dis.join(", ")}`);
    if (m.adv.length && m.dis.length) notes.push("Advantage and disadvantage cancel");
    for (const d of m.dice) notes.push(`${d.source} ${d.expr.startsWith("-") ? d.expr : `+${d.expr}`}`);
    if (m.flat) notes.push(`Exhaustion ${sign(m.flat)}`);
    showRoll(label, rollD20(bonus + m.flat, mode, m.dice.map((d) => d.expr)), notes);
  };
}

export function ModeTags({ kind, ability }: { kind: RollKind; ability?: Ability }) {
  const m = useMods(kind, ability);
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
