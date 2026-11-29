import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
    <div className="relative min-w-0 max-w-sm flex-1">
      <input
        ref={input}
        type="search"
        value={q}
        placeholder="Search this character"
        aria-label="Search this character"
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
        className="h-8 w-full border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent"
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

// Pulses the found row until a tap on a phone, or its x or Escape on desktop.
export function Flash({ target, onDone }: { target: string; onDone: () => void }) {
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
    const position = el.style.position;
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    const onTouch = () => onDone();
    const wait = setTimeout(() => coarse && window.addEventListener("pointerdown", onTouch, { once: true }), 400);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(wait);
      el.removeAttribute("data-flash");
      el.style.position = position;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onTouch);
    };
  }, [el]);

  if (!el || coarse) return null;
  return createPortal(
    <span
      role="button"
      tabIndex={0}
      aria-label="Stop highlighting"
      onClick={(e) => {
        e.stopPropagation();
        onDone();
      }}
      className="absolute right-1 top-1 z-40 flex size-5 cursor-pointer items-center justify-center rounded-full bg-accent text-[11px] font-semibold leading-none text-white shadow"
    >
      x
    </span>,
    el,
  );
}
