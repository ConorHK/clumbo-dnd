import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { PENS, type MapInfo, type Stroke } from "../model/map";
import { useAuth } from "../model/auth";
import { useToast } from "./toast";
import { addStroke, clearStrokes, mapUrl, removeStroke, useStrokes } from "./maps";

interface View {
  s: number;
  x: number;
  y: number;
}

const MAX_ZOOM = 8;
const SIZES = [
  { id: "thin", label: "Thin", px: 4 },
  { id: "thick", label: "Thick", px: 14 },
] as const;
const PEN_NAMES = ["Red", "Black", "White", "Blue", "Yellow"];

const pointsAttr = (p: number[]) => {
  const out: string[] = [];
  for (let i = 0; i < p.length; i += 2) out.push(`${p[i]},${p[i + 1]}`);
  return out.join(" ");
};

export function MapViewer({ map, dm, onClose }: { map: MapInfo; dm?: boolean; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const toast = useToast();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const [strokes, setStrokes] = useStrokes(map);
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState<Stroke["color"]>(PENS[0]);
  const [pen, setPen] = useState<(typeof SIZES)[number]>(SIZES[0]);
  const [live, setLive] = useState<number[] | null>(null);
  const [arming, setArming] = useState<"mine" | "all" | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef<{ x: number; y: number; d: number } | null>(null);
  const tapped = useRef(0);
  const stroke = useRef<number[] | null>(null);
  const me = user?.id ?? "";
  const [pageZoom] = useState(() => Number(getComputedStyle(document.documentElement).getPropertyValue("--zoom")) || 1);
  const mine = strokes.filter((s) => s.by === me);

  const fitOf = (w: number, h: number) => {
    const r = box.current!.getBoundingClientRect();
    const s = Math.min(r.width / w, r.height / h, 1);
    return { s, x: (r.width - w * s) / 2, y: (r.height - h * s) / 2 };
  };
  const minZoom = () => (size ? fitOf(size.w, size.h).s : 1) / 2;
  const zoomAt = (factor: number, cx: number, cy: number) =>
    setView((v) => {
      const s = Math.min(MAX_ZOOM, Math.max(minZoom(), v.s * factor));
      return { s, x: cx - ((cx - v.x) * s) / v.s, y: cy - ((cy - v.y) * s) / v.s };
    });
  const center = () => {
    const r = box.current!.getBoundingClientRect();
    return { x: r.width / 2, y: r.height / 2 };
  };
  const fit = () => size && setView(fitOf(size.w, size.h));

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", key);
      el.removeEventListener("wheel", wheel);
    };
  });

  useEffect(() => {
    if (!arming) return;
    const t = setTimeout(() => setArming(null), 3000);
    return () => clearTimeout(t);
  }, [arming]);

  const fail = (err: unknown) => toast({ text: "Could not save the drawing", detail: (err as Error).message });

  const local = (e: ReactPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onMap = (p: { x: number; y: number }) => [(p.x - view.x) / view.s, (p.y - view.y) / view.s];
  const gesture = () => {
    const [a, b] = [...pointers.current.values()];
    if (!a) return null;
    if (!b) return { x: a.x, y: a.y, d: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const cancelStroke = () => {
    stroke.current = null;
    setLive(null);
  };
  const finishStroke = () => {
    const points = stroke.current;
    cancelStroke();
    if (!points) return;
    const s = { id: crypto.randomUUID(), color, width: pen.px / view.s, points: points.length === 2 ? [...points, ...points] : points };
    setStrokes((all) => [...all, { ...s, by: me }]);
    addStroke(map.id, s).then(setStrokes, fail);
  };

  const down = (e: ReactPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    last.current = gesture();
    if (pointers.current.size > 1) return cancelStroke();
    if (drawing) {
      stroke.current = onMap(local(e));
      setLive(stroke.current);
      return;
    }
    const t = Date.now();
    if (t - tapped.current < 300) {
      const p = local(e);
      zoomAt(2, p.x, p.y);
    }
    tapped.current = t;
  };
  const move = (e: ReactPointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (stroke.current && pointers.current.size === 1) {
      const pts = stroke.current;
      const [x, y] = onMap(p);
      if (Math.hypot(x! - pts.at(-2)!, y! - pts.at(-1)!) * view.s < 2) return;
      stroke.current = [...pts, x!, y!];
      setLive(stroke.current);
      return;
    }
    const g = gesture();
    const l = last.current;
    if (!g || !l) return;
    setView((v) => ({ ...v, x: v.x + g.x - l.x, y: v.y + g.y - l.y }));
    if (g.d && l.d) zoomAt(g.d / l.d, g.x, g.y);
    last.current = g;
  };
  const up = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    last.current = gesture();
    if (stroke.current && pointers.current.size === 0) finishStroke();
  };

  const undo = () => {
    const s = mine.at(-1);
    if (!s) return;
    setStrokes((all) => all.filter((x) => x.id !== s.id));
    removeStroke(map.id, s.id).then(setStrokes, fail);
  };
  const clear = (who: "mine" | "all") => {
    if (arming !== who) return setArming(who);
    setArming(null);
    setStrokes((all) => (who === "all" ? [] : all.filter((x) => x.by !== me)));
    clearStrokes(map.id, who === "all").then(setStrokes, fail);
    toast({ text: who === "all" ? "Cleared every drawing" : "Cleared your drawings" });
  };

  const shown = live ? [...strokes, { id: "live", by: me, color, width: pen.px / view.s, points: live }] : strokes;

  return (
    <div role="dialog" aria-label={map.name} className="fixed inset-0 z-50 flex flex-col bg-black">
      <header className="flex items-center gap-2 bg-black/80 px-3 py-2 text-white">
        <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold">{map.name}</h2>
        <ViewerBtn label={drawing ? "Stop drawing" : "Draw on the map"} on={drawing} onClick={() => setDrawing(!drawing)}>
          Draw
        </ViewerBtn>
        <ViewerBtn label="Zoom out" onClick={() => zoomAt(1 / 1.5, center().x, center().y)}>
          -
        </ViewerBtn>
        <ViewerBtn label="Zoom in" onClick={() => zoomAt(1.5, center().x, center().y)}>
          +
        </ViewerBtn>
        <ViewerBtn label="Fit the map" onClick={fit}>
          Fit
        </ViewerBtn>
        <ViewerBtn label="Close the map" onClick={onClose}>
          Close
        </ViewerBtn>
      </header>
      <div
        ref={box}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{ zoom: 1 / pageZoom }}
        className={`relative flex-1 touch-none overflow-hidden select-none ${drawing ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
      >
        {!size && !failed && <p className="absolute inset-0 flex items-center justify-center text-[13px] text-white/70">Loading map...</p>}
        {failed && <p className="absolute inset-0 flex items-center justify-center text-[13px] text-white/70">Could not load this map.</p>}
        <div
          className={`absolute left-0 top-0 origin-top-left will-change-transform ${size ? "" : "invisible"}`}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
        >
          <img
            src={mapUrl(map)}
            alt={map.name}
            draggable={false}
            onLoad={(e) => {
              const w = e.currentTarget.naturalWidth;
              const h = e.currentTarget.naturalHeight;
              setSize({ w, h });
              setView(fitOf(w, h));
            }}
            onError={() => setFailed(true)}
            className="block max-w-none"
          />
          {size && (
            <svg aria-hidden width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} className="pointer-events-none absolute left-0 top-0">
              {shown.map((s) => (
                <polyline
                  key={s.id}
                  points={pointsAttr(s.points)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </svg>
          )}
        </div>
      </div>
      {drawing ? (
        <footer className="flex flex-wrap items-center gap-2 bg-black/80 px-3 py-2 text-white">
          {PENS.map((p, i) => (
            <button
              key={p}
              type="button"
              title={PEN_NAMES[i]}
              aria-label={`${PEN_NAMES[i]} pen`}
              aria-pressed={color === p}
              onClick={() => setColor(p)}
              className={`size-7 rounded-full border-2 ${color === p ? "border-white" : "border-white/20"}`}
              style={{ background: p }}
            />
          ))}
          {SIZES.map((sz) => (
            <ViewerBtn key={sz.id} label={`${sz.label} pen`} on={pen.id === sz.id} onClick={() => setPen(sz)}>
              {sz.label}
            </ViewerBtn>
          ))}
          <span className="flex-1" />
          <ViewerBtn label="Undo your last line" onClick={undo} disabled={mine.length === 0}>
            Undo
          </ViewerBtn>
          <ViewerBtn label="Clear your drawings" onClick={() => clear("mine")} disabled={mine.length === 0}>
            {arming === "mine" ? "Tap to clear" : "Clear mine"}
          </ViewerBtn>
          {dm && (
            <ViewerBtn label="Clear every drawing" onClick={() => clear("all")} disabled={strokes.length === 0}>
              {arming === "all" ? "Tap to clear all" : "Clear all"}
            </ViewerBtn>
          )}
        </footer>
      ) : (
        <p className="bg-black/80 px-3 py-1.5 text-center text-[11px] text-white/60">Drag to move. Pinch, scroll or double tap to zoom.</p>
      )}
      {drawing && <p className="bg-black/80 px-3 pb-1.5 text-center text-[11px] text-white/60">Draw with one finger. Move with two.</p>}
    </div>
  );
}

function ViewerBtn({
  label,
  on,
  disabled,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`h-8 min-w-8 border px-2 text-[13px] font-medium disabled:opacity-40 ${on ? "border-white bg-white text-black" : "border-white/25 text-white hover:bg-white/10"}`}
    >
      {children}
    </button>
  );
}
