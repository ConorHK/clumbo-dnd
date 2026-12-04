import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { mapStore } from "./maps";
import { cleanImage } from "./images";
import { DAY, type MapInfo, type Stroke } from "../model/map";
import type { Campaign } from "../model/types";
import { sample } from "../model/sample";

const text = (s: string) => new TextEncoder().encode(s);
const join = (...parts: (Uint8Array | number[])[]) => new Uint8Array(parts.flatMap((p) => [...p]));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function chunk(type: string, data: Uint8Array | number[]) {
  const body = join(text(type), data);
  return join(be32(data.length), body, be32(Bun.hash.crc32(body)));
}

const png = (w: number, h: number, extra: Uint8Array[] = []) =>
  join(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    chunk("IHDR", [...be32(w), ...be32(h), 8, 2, 0, 0, 0]),
    ...extra,
    chunk("IDAT", [1, 2, 3]),
    chunk("IEND", []),
    text("<script>alert(1)</script>"),
  );

const segment = (marker: number, body: Uint8Array | number[]) => join([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255], body);
const exif = join(text("Exif\0\0MM\0*"), [0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0], text("GPS 51.5N 0.1W"));
const jpeg = join(
  [0xff, 0xd8],
  segment(0xe1, exif),
  segment(0xe0, join(text("JFIF\0"), [1, 1, 0, 0, 1, 0, 1, 0, 0])),
  segment(0xfe, text("secret comment")),
  segment(0xc0, [8, 0, 200, 1, 44, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]),
  segment(0xda, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]),
  [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56],
  [0xff, 0xd9],
  text("PK hidden zip"),
);

test("PNG uploads keep only picture chunks", () => {
  const out = cleanImage(png(640, 480, [chunk("tEXt", text("Author\0Secret")), chunk("eXIf", text("GPS"))]));
  if ("error" in out) throw new Error(out.error);
  expect(out).toMatchObject({ type: "image/png", width: 640, height: 480 });
  const s = new TextDecoder().decode(out.data);
  expect(s).not.toContain("Secret");
  expect(s).not.toContain("GPS");
  expect(s).not.toContain("script");
  expect(new TextDecoder().decode(out.data.slice(-8, -4))).toBe("IEND");
});

test("JPEG uploads drop metadata and trailing data but keep the rotation", () => {
  const out = cleanImage(jpeg);
  if ("error" in out) throw new Error(out.error);
  expect(out).toMatchObject({ type: "image/jpeg", width: 300, height: 200 });
  const s = new TextDecoder("latin1").decode(out.data);
  expect(s).not.toContain("GPS");
  expect(s).not.toContain("secret comment");
  expect(s).not.toContain("PK hidden");
  expect(s).toContain("JFIF");
  expect(s).toContain("Exif");
  expect([...out.data.slice(-2)]).toEqual([0xff, 0xd9]);
});

test("anything that is not a clean PNG or JPEG is refused", () => {
  expect(cleanImage(text("<svg onload=alert(1)>"))).toEqual({ error: "Choose a PNG or JPEG image." });
  expect(cleanImage(png(20000, 10))).toMatchObject({ error: expect.stringContaining("pixels") });
  const broken = png(10, 10);
  broken.set([broken[20]! ^ 1], 20);
  expect(cleanImage(broken)).toEqual({ error: "This PNG is damaged." });
  expect(cleanImage(jpeg.slice(0, 60))).toMatchObject({ error: expect.any(String) });
});

const dm = { id: "dm", name: "Dee", admin: false };
const pat = { id: "pat", name: "Pat", admin: false };
const out = { id: "out", name: "Out", admin: false };
const camp: Campaign = { id: "camp", name: "Camp", dm: "dm", players: ["pat"], members: ["rae"], updatedAt: 1 };
const chars = [{ ...sample, id: "rae", owner: "pat" }];
let clock = 1_000_000;
const dir = mkdtempSync(`${tmpdir()}/maps-`);
const store = mapStore(
  new Database(":memory:"),
  dir,
  { campaign: (id) => (id === "camp" ? camp : null), characters: () => chars, changed: () => {} },
  () => clock,
);
const call = (u: typeof dm, method: string, path: string, body?: BodyInit) =>
  store.route(new Request(`http://x${path}`, { method, body }), new URL(`http://x${path}`).pathname, u);

test("only the DM uploads, and players see shared maps only", async () => {
  expect((await call(pat, "POST", "/api/campaigns/camp/maps?name=Cave", png(10, 10)))!.status).toBe(403);
  const res = await call(dm, "POST", "/api/campaigns/camp/maps?name=Cave%3Cb%3E.png", png(10, 10));
  const m = (await res!.json()) as MapInfo;
  expect(m).toMatchObject({ name: "Cave b", shared: false, expiresAt: clock + DAY });
  expect(await (await call(pat, "GET", "/api/campaigns/camp/maps"))!.json()).toEqual([]);
  expect((await call(pat, "GET", `/api/maps/${m.id}/image`))!.status).toBe(404);
  expect((await call(out, "GET", "/api/campaigns/camp/maps"))!.status).toBe(403);
  await call(dm, "PATCH", `/api/maps/${m.id}`, JSON.stringify({ shared: true }));
  const img = (await call(pat, "GET", `/api/maps/${m.id}/image`))!;
  expect(img.headers.get("content-type")).toBe("image/png");
  expect(img.headers.get("x-content-type-options")).toBe("nosniff");
  expect(new TextDecoder().decode(await img.arrayBuffer())).not.toContain("script");
  expect((await call(pat, "PATCH", `/api/maps/${m.id}`, JSON.stringify({ shared: false })))!.status).toBe(403);
});

test("maps delete themselves after a day unless kept longer", async () => {
  const kept = (await (await call(dm, "POST", "/api/campaigns/camp/maps?name=World&keep=forever", png(10, 10)))!.json()) as MapInfo;
  const week = (await (await call(dm, "POST", "/api/campaigns/camp/maps?name=Town", png(10, 10)))!.json()) as MapInfo;
  await call(dm, "PATCH", `/api/maps/${week.id}`, JSON.stringify({ keep: "week" }));
  clock += DAY + 1;
  const names = ((await (await call(dm, "GET", "/api/campaigns/camp/maps"))!.json()) as MapInfo[]).map((m) => m.name).sort();
  expect(names).toEqual(["Town", "World"]);
  expect(existsSync(`${dir}/${kept.id}`)).toBe(true);
  clock += 7 * DAY;
  store.sweep();
  expect(existsSync(`${dir}/${week.id}`)).toBe(false);
  expect(((await (await call(dm, "GET", "/api/campaigns/camp/maps"))!.json()) as MapInfo[]).map((m) => m.name)).toEqual(["World"]);
});

test("everyone who sees a map draws on it and clears only their own lines", async () => {
  const m = (await (await call(dm, "POST", "/api/campaigns/camp/maps?name=Board&keep=forever", png(100, 50)))!.json()) as MapInfo;
  const line = (id: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ id, color: "#e11d48", width: 4, points: [1, 2, 30, 40], ...extra });
  expect((await call(pat, "POST", `/api/maps/${m.id}/strokes`, line("p1")))!.status).toBe(404);
  await call(dm, "PATCH", `/api/maps/${m.id}`, JSON.stringify({ shared: true }));
  await call(dm, "POST", `/api/maps/${m.id}/strokes`, line("d1"));
  await call(pat, "POST", `/api/maps/${m.id}/strokes`, line("p1", { by: "dm", points: [-5, 2, 9999, 40] }));
  const all = (await (await call(pat, "GET", `/api/maps/${m.id}/strokes`))!.json()) as Stroke[];
  expect(all.map((s) => [s.id, s.by])).toEqual([
    ["d1", "dm"],
    ["p1", "pat"],
  ]);
  expect(all[1]!.points).toEqual([0, 2, 100, 40]);
  expect((await call(pat, "POST", `/api/maps/${m.id}/strokes`, line("bad", { color: "url(#x)" })))!.status).toBe(400);
  expect((await call(pat, "POST", `/api/maps/${m.id}/strokes`, line("bad", { points: [1, "<script>"] })))!.status).toBe(400);
  expect((await call(pat, "DELETE", `/api/maps/${m.id}/strokes/d1`))!.status).toBe(403);
  expect((await call(pat, "DELETE", `/api/maps/${m.id}/strokes?who=all`))!.status).toBe(403);
  const left = (await (await call(pat, "DELETE", `/api/maps/${m.id}/strokes`))!.json()) as Stroke[];
  expect(left.map((s) => s.id)).toEqual(["d1"]);
  await call(pat, "POST", `/api/maps/${m.id}/strokes`, line("p2"));
  expect(await (await call(dm, "DELETE", `/api/maps/${m.id}/strokes?who=all`))!.json()).toEqual([]);
});
