import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { roll as rollExpr, type Roll } from "../model/rules";
import { Dice } from "./kit";

interface Note {
  kind: "note";
  id: number;
  text: string;
  detail?: string;
  undo?: () => void;
}

interface RollNote {
  kind: "roll";
  id: number;
  label: string;
  result: Roll;
}

type Toast = Note | RollNote;
type Show = (t: Omit<Note, "id" | "kind">) => void;
type RollFn = (label: string, expr: string) => void;

const ShowCtx = createContext<Show>(() => {});
const RollCtx = createContext<RollFn>(() => {});

export const useToast = () => useContext(ShowCtx);
export const useRoll = () => useContext(RollCtx);

let next = 0;
const SPIN_MS = 600;

export function ToastHost({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => setList((l) => l.filter((x) => x.id !== id)), []);

  const add = useCallback(
    (t: Toast, ms: number) => {
      setList((l) => [...l.slice(-2), t]);
      setTimeout(() => dismiss(t.id), ms);
    },
    [dismiss],
  );

  const show = useCallback<Show>((t) => add({ ...t, kind: "note", id: ++next }, 4000), [add]);
  const roll = useCallback<RollFn>(
    (label, expr) => add({ kind: "roll", id: ++next, label, result: rollExpr(expr) }, 6000),
    [add],
  );

  return (
    <ShowCtx.Provider value={show}>
      <RollCtx.Provider value={roll}>
        {children}
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex flex-col items-center gap-2 px-4 lg:bottom-6">
          {list.map((t) => (
            <div
              key={t.id}
              role="status"
              onClick={() => dismiss(t.id)}
              className="toast-in pointer-events-auto w-full max-w-sm cursor-pointer rounded-lg border border-line bg-raised shadow-2xl shadow-black/40"
            >
              {t.kind === "roll" ? <RollBody t={t} /> : <NoteBody t={t} dismiss={dismiss} />}
            </div>
          ))}
        </div>
      </RollCtx.Provider>
    </ShowCtx.Provider>
  );
}

function NoteBody({ t, dismiss }: { t: Note; dismiss: (id: number) => void }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2 text-[13px]">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{t.text}</div>
        {t.detail && <div className="truncate text-xs text-muted">{t.detail}</div>}
      </div>
      {t.undo && (
        <button
          type="button"
          className="rounded px-2 py-1 text-xs font-medium text-accent hover:bg-accent/10"
          onClick={(e) => {
            e.stopPropagation();
            t.undo?.();
            dismiss(t.id);
          }}
        >
          Undo
        </button>
      )}
    </div>
  );
}

function natOf(r: Roll) {
  return /^1?d20([+-]|$)/.test(r.expr) ? r.rolls[0] : undefined;
}

function detailOf(r: Roll) {
  const nat = natOf(r);
  if (nat !== undefined) {
    const bonus = r.total - nat;
    return `d20 rolled ${nat}${bonus ? `, ${bonus > 0 ? "+" : ""}${bonus}` : ""}`;
  }
  return `${r.expr}, rolled ${r.rolls.join(" + ")}`;
}

function RollBody({ t }: { t: RollNote }) {
  const [spinning, setSpinning] = useState(true);
  const [shown, setShown] = useState(() => rollExpr(t.result.expr).total);

  useEffect(() => {
    const tick = setInterval(() => setShown(rollExpr(t.result.expr).total), 50);
    const stop = setTimeout(() => {
      clearInterval(tick);
      setSpinning(false);
    }, SPIN_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(stop);
    };
  }, [t.result.expr]);

  const nat = natOf(t.result);
  const tone = spinning ? "text-muted" : nat === 20 ? "text-ok" : nat === 1 ? "text-danger" : "text-fg";

  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <Dice className={`size-7 text-accent ${spinning ? "dice-tumble" : ""}`} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium">{t.label}</div>
        <div className="truncate text-xs text-muted">
          {spinning ? "Rolling..." : nat === 20 ? "Natural 20!" : nat === 1 ? "Natural 1" : detailOf(t.result)}
        </div>
      </div>
      <div key={spinning ? "spin" : "done"} className={`text-3xl font-bold tabular-nums ${tone} ${spinning ? "" : "roll-pop"}`}>
        {spinning ? shown : t.result.total}
      </div>
    </div>
  );
}
