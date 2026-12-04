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

export const mapName = (raw: string) =>
  raw
    .replace(/\.(png|jpe?g)$/i, "")
    .replace(/[^\p{L}\p{N} '()_,.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "Map";
