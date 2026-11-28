import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { GLOSSARY } from "../model/glossary";

interface Tip {
  term: string;
  x: number;
  y: number;
  below: boolean;
}

const WIDTH = 256;
const Ctx = createContext<(t: Tip) => void>(() => {});

export function TipHost({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [tip]);

  return (
    <Ctx.Provider value={setTip}>
      {children}
      {tip && (
        <div
          role="tooltip"
          className="fixed z-50 rounded-lg border border-line bg-raised p-3 text-[13px] leading-relaxed normal-case tracking-normal text-fg shadow-2xl shadow-black/30"
          style={{ left: tip.x, top: tip.y, width: WIDTH, transform: tip.below ? undefined : "translateY(-100%)" }}
        >
          <div className="mb-1 font-semibold">{tip.term}</div>
          <div className="text-muted">{GLOSSARY[tip.term]}</div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function Term({ k, children }: { k: string; children?: ReactNode }) {
  const show = useContext(Ctx);
  if (!GLOSSARY[k]) return <>{children ?? k}</>;
  return (
    <span
      role="button"
      tabIndex={0}
      className="cursor-help underline decoration-faint decoration-dotted underline-offset-2"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const below = r.bottom + 160 < window.innerHeight;
        show({
          term: k,
          x: Math.min(Math.max(8, r.left), window.innerWidth - WIDTH - 8),
          y: below ? r.bottom + 6 : r.top - 6,
          below,
        });
      }}
    >
      {children ?? k}
    </span>
  );
}
