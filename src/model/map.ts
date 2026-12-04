export interface MapInfo {
  id: string;
  campaignId: string;
  name: string;
  shared: boolean;
  type: "image/png" | "image/jpeg";
  width: number;
  height: number;
  bytes: number;
  createdAt: number;
  expiresAt: number | null;
}

export const MAP_MAX_BYTES = 50_000_000;

export const DAY = 86_400_000;

export const KEEP = [
  { id: "day", label: "1 day", ms: DAY },
  { id: "week", label: "1 week", ms: 7 * DAY },
  { id: "forever", label: "Forever", ms: null },
] as const;

export type Keep = (typeof KEEP)[number]["id"];

export const expiryFor = (keep: Keep, now: number) => {
  const ms = KEEP.find((k) => k.id === keep)?.ms;
  return ms === undefined ? now + DAY : ms === null ? null : now + ms;
};

export const PENS = ["#e11d48", "#111827", "#f8fafc", "#2563eb", "#facc15"] as const;

export interface Stroke {
  id: string;
  by: string;
  color: (typeof PENS)[number];
  width: number;
  points: number[];
}

export const MAX_STROKES = 2000;
const MAX_POINTS = 8000;

export function cleanStroke(raw: unknown, m: Pick<MapInfo, "width" | "height">, by: string): Stroke | null {
  const s = raw as Partial<Stroke> | null;
  if (!s || typeof s.id !== "string" || !/^[\w-]{1,40}$/.test(s.id)) return null;
  if (!PENS.includes(s.color as Stroke["color"])) return null;
  if (typeof s.width !== "number" || !(s.width > 0) || s.width > 500) return null;
  if (!Array.isArray(s.points) || s.points.length < 2 || s.points.length > MAX_POINTS * 2 || s.points.length % 2) return null;
  if (!s.points.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const side = Math.max(m.width, m.height);
  const points = s.points.map((n) => Math.round(Math.min(side, Math.max(0, n)) * 10) / 10);
  return { id: s.id, by, color: s.color as Stroke["color"], width: Math.round(s.width * 10) / 10, points };
}

export const mapName = (raw: string) =>
  raw
    .replace(/\.(png|jpe?g)$/i, "")
    .replace(/[^\p{L}\p{N} '()_,.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "Map";
