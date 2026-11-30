import { useEffect, useMemo, useRef, useState } from "react";
import { search, type Entry } from "../model/search";

export function SheetSearch({ index, onPick }: { index: Entry[]; onPick: (e: Entry) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => search(index, q), [index, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = (e: Entry) => {
    onPick(e);
    setQ("");
    setOpen(false);
    input.current?.blur();
  };

  return (
    <div className="relative w-full">
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted"
      >
        <circle cx="8.5" cy="8.5" r="5.5" />
        <path d="M12.5 12.5 17 17" />
      </svg>
      <input
        ref={input}
        type="search"
        size={1}
        value={q}
        aria-label="Search"
        onChange={(e) => {
          setQ(e.target.value);
          setSel(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setSel((n) => Math.min(n + 1, results.length - 1));
          else if (e.key === "ArrowUp") setSel((n) => Math.max(n - 1, 0));
          else if (e.key === "Enter" && results[sel]) pick(results[sel]);
          else if (e.key === "Escape") input.current?.blur();
          else return;
          e.preventDefault();
        }}
        className="h-10 w-full border border-line bg-panel pl-10 pr-3 text-[15px] outline-none focus:border-accent"
      />
      {open && results.length > 0 && (
        <div className="absolute inset-x-0 top-full z-40 mt-1 border border-line bg-panel shadow-2xl shadow-black/30">
          {results.map((e, n) => (
            <button
              key={`${e.key}-${e.label}`}
              type="button"
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => pick(e)}
              className={`flex w-full items-baseline gap-2 px-3 py-2 text-left text-[13px] ${n === sel ? "bg-raised" : "hover:bg-raised"}`}
            >
              <span className="truncate font-medium">{e.label}</span>
              <span className="shrink-0 text-[12px] text-muted">{e.kind}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const visibleFind = (key: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-find="${CSS.escape(key)}"]`)].find((el) => el.getClientRects().length > 0);

// Pulses the found row until a tap on a phone, or the x in the bottom bar or Escape on desktop.
export function Flash({ target, label, onDone }: { target: string; label: string; onDone: () => void }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const coarse = matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    let tries = 0;
    let raf = 0;
    const look = () => {
      const found = visibleFind(target);
      if (found) setEl(found);
      else if (tries++ < 30) raf = requestAnimationFrame(look);
      else onDone();
    };
    look();
    return () => cancelAnimationFrame(raf);
  }, [target]);

  useEffect(() => {
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.setAttribute("data-flash", "");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    const onTouch = () => onDone();
    const wait = setTimeout(() => coarse && window.addEventListener("pointerdown", onTouch, { once: true }), 400);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(wait);
      el.removeAttribute("data-flash");
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onTouch);
    };
  }, [el]);

  if (!el || coarse) return null;
  return (
    <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 border border-line bg-panel py-1.5 pl-3 pr-1.5 text-[13px] shadow-2xl shadow-black/30">
      <span className="font-medium">{label}</span>
      <button type="button" aria-label="Stop highlighting" onClick={onDone} className="flex size-6 items-center justify-center text-muted hover:bg-raised hover:text-fg">
        x
      </button>
    </div>
  );
}
