import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { hasDice, mainDie, roll as rollExpr, type Roll } from "../model/rules";
import { Die } from "./dice";

interface Hint {
  roll: string;
  add: number;
  sides: number;
  mode?: "adv" | "dis";
  why?: string;
}

interface Note {
  kind: "note";
  id: number;
  text: string;
  detail?: ReactNode;
  undo?: () => void;
  ms?: number;
  hint?: Hint;
}

interface RollNote {
  kind: "roll";
  id: number;
  label: string;
  result: Roll;
  notes: string[];
}

type Toast = Note | RollNote;
type Show = (t: Omit<Note, "id" | "kind">) => void;
type RollFn = (label: string, expr: string) => void;
type ShowRollFn = (label: string, result: Roll, notes: string[]) => void;

const ShowCtx = createContext<Show>(() => {});
const RollCtx = createContext<RollFn>(() => {});
const ShowRollCtx = createContext<ShowRollFn>(() => {});

export const useToast = () => useContext(ShowCtx);
export const useRoll = () => useContext(RollCtx);
export const useShowRoll = () => useContext(ShowRollCtx);

let next = 0;
const SPIN_MS = 600;

export function ToastHost({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => setList((l) => l.filter((x) => x.id !== id)), []);

  const add = useCallback(
    (t: Toast, ms: number) => {
      setList((l) => {
        const plain = l.filter((x) => x.kind !== "note" || !x.undo).slice(-2);
        return [...l.filter((x) => plain.includes(x) || (x.kind === "note" && x.undo)), t];
      });
      setTimeout(() => dismiss(t.id), ms);
    },
    [dismiss],
  );

  const show = useCallback<Show>((t) => add({ ...t, kind: "note", id: ++next }, t.ms ?? 4000), [add]);
  const roll = useCallback<RollFn>(
    (label, expr) => {
      const result = rollExpr(expr);
      if (hasDice(expr)) add({ kind: "roll", id: ++next, label, result, notes: [] }, 6000);
      else add({ kind: "note", id: ++next, text: `${label}: ${result.total}` }, 4000);
    },
    [add],
  );
  const showRoll = useCallback<ShowRollFn>((label, result, notes) => add({ kind: "roll", id: ++next, label, result, notes }, 6000), [add]);

  return (
    <ShowCtx.Provider value={show}>
      <ShowRollCtx.Provider value={showRoll}>
        <RollCtx.Provider value={roll}>
          {children}
          <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6">
            {list.map((t) => (
              <div
                key={t.id}
                role="status"
                onClick={() => dismiss(t.id)}
                className={`toast-in pointer-events-auto w-full cursor-pointer border border-line bg-raised shadow-2xl shadow-black/40 ${
                  t.kind === "roll" || t.hint ? "max-w-md" : "max-w-sm"
                }`}
              >
                {t.kind === "roll" ? <RollBody t={t} /> : t.hint ? <HintBody t={t} hint={t.hint} /> : <NoteBody t={t} dismiss={dismiss} />}
              </div>
            ))}
          </div>
        </RollCtx.Provider>
      </ShowRollCtx.Provider>
    </ShowCtx.Provider>
  );
}

function NoteBody({ t, dismiss }: { t: Note; dismiss: (id: number) => void }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2 text-[13px]">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{t.text}</div>
        {t.detail && <div className="text-xs text-muted">{t.detail}</div>}
      </div>
      {t.undo && (
        <button
          type="button"
          className="px-2 py-1 text-xs font-medium text-accent hover:bg-accent/10"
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

function HintBody({ t, hint }: { t: Note; hint: Hint }) {
  const tone = hint.mode === "adv" ? "text-ok" : hint.mode === "dis" ? "text-danger" : "text-accent";
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {hint.sides > 0 && <Die sides={hint.sides} className={`size-10 shrink-0 ${tone}`} />}
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium uppercase tracking-wider text-muted">{t.text}</div>
        <div className="text-[22px] font-semibold leading-snug">
          {hint.roll}
          {hint.add !== 0 && (
            <span className="whitespace-nowrap text-accent">
              {" "}
              {hint.add > 0 ? "+" : "-"} {Math.abs(hint.add)}
            </span>
          )}
        </div>
        {hint.mode && (
          <div className={`text-[13px] font-medium ${tone}`}>
            {hint.mode === "adv" ? "Advantage" : "Disadvantage"}
            {hint.why && <span className="font-normal text-muted">: {hint.why}</span>}
          </div>
        )}
        {t.detail && <div className="text-[13px] text-muted">{t.detail}</div>}
      </div>
    </div>
  );
}

function natOf(r: Roll) {
  if (!r.expr.startsWith("1d20") || r.dice[0]?.sides !== 20) return undefined;
  return r.dice[r.dropped === 0 ? 1 : 0]?.value;
}

function modifierOf(r: Roll) {
  const kept = r.dice.reduce((sum, d, i) => (i === r.dropped ? sum : sum + (d.neg ? -d.value : d.value)), 0);
  const m = r.total - kept;
  return m === 0 ? "" : m > 0 ? `+${m}` : `${m}`;
}

function Faces({ r, tone }: { r: Roll; tone: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {r.dice.map((d, i) => (
        <span key={i} className={`inline-flex items-center ${i === r.dropped ? "opacity-30" : ""}`}>
          {d.neg && <span className="text-xs font-medium text-muted">-</span>}
          <Die sides={d.sides} value={d.value} className={`size-6 ${i === r.dropped ? "text-muted" : tone}`} />
        </span>
      ))}
      {modifierOf(r) && <span className="text-xs font-medium text-muted tabular-nums">{modifierOf(r)}</span>}
    </div>
  );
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
  const dieTone = nat === 20 ? "text-ok" : nat === 1 ? "text-danger" : "text-accent";

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Die sides={mainDie(t.result.expr)} className={`size-10 shrink-0 ${dieTone} ${spinning ? "dice-tumble" : ""}`} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">
          {t.label}
          {t.result.mode && (
            <span className={`ml-1.5 ${t.result.mode === "adv" ? "text-ok" : "text-danger"}`}>
              {t.result.mode === "adv" ? "Advantage" : "Disadvantage"}
            </span>
          )}
          {!spinning && nat === 20 && <span className="ml-1.5 text-ok">Natural 20!</span>}
          {!spinning && nat === 1 && <span className="ml-1.5 text-danger">Natural 1</span>}
        </div>
        <div className="mt-0.5 min-h-6 text-xs text-muted">
          {spinning ? <span className="leading-6">Rolling {t.result.expr}...</span> : <Faces r={t.result} tone={dieTone} />}
        </div>
        {t.notes.length > 0 && <div className="mt-0.5 text-[11px] leading-snug text-faint">{t.notes.join(" / ")}</div>}
      </div>
      <div key={spinning ? "spin" : "done"} className={`text-5xl font-bold leading-none tabular-nums ${tone} ${spinning ? "" : "roll-pop"}`}>
        {spinning ? shown : t.result.total}
      </div>
    </div>
  );
}
