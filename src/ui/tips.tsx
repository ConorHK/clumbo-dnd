import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { GLOSSARY } from "../model/glossary";

interface Tip {
  title: string;
  text: string;
  x: number;
  y: number;
  below: boolean;
}

type ShowTip = (el: Element, title: string, text: string) => void;

const WIDTH = 256;
const Ctx = createContext<ShowTip>(() => {});

export const useTip = () => useContext(Ctx);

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

  const show: ShowTip = (el, title, text) => {
    const r = el.getBoundingClientRect();
    const z = Number(document.documentElement.style.zoom) || 1;
    const below = r.bottom + 160 * z < window.innerHeight;
    setTip({
      title,
      text,
      x: Math.min(Math.max(8, r.left), window.innerWidth - WIDTH * z - 8) / z,
      y: (below ? r.bottom + 6 : r.top - 6) / z,
      below,
    });
  };

  return (
    <Ctx.Provider value={show}>
      {children}
      {tip && (
        <div
          role="tooltip"
          className="fixed z-[70] border border-line bg-raised p-3 text-[13px] leading-relaxed normal-case tracking-normal text-fg shadow-2xl shadow-black/30"
          style={{ left: tip.x, top: tip.y, width: WIDTH, transform: tip.below ? undefined : "translateY(-100%)" }}
        >
          <div className="mb-1 font-semibold">{tip.title}</div>
          <div className="text-muted">{tip.text}</div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function Term({ k, children }: { k: string; children?: ReactNode }) {
  const show = useTip();
  const text = GLOSSARY[k];
  if (!text) return <>{children ?? k}</>;
  return (
    <span
      role="button"
      tabIndex={0}
      className="cursor-help underline decoration-faint decoration-dotted underline-offset-2"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.stopPropagation();
        e.preventDefault();
        show(e.currentTarget, k, text);
      }}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        show(e.currentTarget, k, text);
      }}
    >
      {children ?? k}
    </span>
  );
}
