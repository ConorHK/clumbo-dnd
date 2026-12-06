import type { Database } from "bun:sqlite";
import { mkdirSync, rmSync } from "node:fs";
import type { Campaign, Character } from "../model/types";
import { inCampaign, isDm, type User } from "../model/perm";
import { MAP_MAX_BYTES, MAX_STROKES, cleanStroke, expiryFor, mapName, type Keep, type MapInfo, type Stroke } from "../model/map";
import { cleanImage } from "./images";
import { err } from "./http";
import type { Audit } from "./audit";

interface Lookup {
  campaign: (id: string) => Campaign | null;
  characters: () => Character[];
  changed: (campaignId: string) => void;
  audit?: Audit;
}

const SWEEP_MS = 3_600_000;

export function mapStore(db: Database, dir: string, look: Lookup, now = () => Date.now()) {
  mkdirSync(dir, { recursive: true });
  db.exec("create table if not exists maps (id text primary key, campaign_id text not null, expires_at integer, body text not null)");
  const byCampaign = db.query<{ body: string }, [string]>("select body from maps where campaign_id = ?");
  const get = db.query<{ body: string }, [string]>("select body from maps where id = ?");
  const put = db.query("insert or replace into maps (id, campaign_id, expires_at, body) values ($id, $cid, $exp, $body)");
  const remove = db.query("delete from maps where id = ?");
  const expired = db.query<{ body: string }, [number]>("select body from maps where expires_at is not null and expires_at <= ?");
  db.exec("create table if not exists map_strokes (map_id text primary key, body text not null)");
  const getStrokes = db.query<{ body: string }, [string]>("select body from map_strokes where map_id = ?");
  const putStrokes = db.query("insert or replace into map_strokes (map_id, body) values ($id, $body)");
  const dropStrokes = db.query("delete from map_strokes where map_id = ?");
  const strokesOf = (id: string) => {
    const row = getStrokes.get(id);
    return row ? (JSON.parse(row.body) as Stroke[]) : [];
  };
  const setStrokes = (m: MapInfo, strokes: Stroke[]) => {
    if (strokes.length) putStrokes.run({ id: m.id, body: JSON.stringify(strokes) });
    else dropStrokes.run(m.id);
    look.changed(m.campaignId);
    return Response.json(strokes);
  };

  const fileOf = (id: string) => `${dir}/${id}`;
  const audit = (u: User, m: MapInfo, action: string, detail?: string) =>
    look.audit?.(u, { action, target: m.name, detail, campaignId: m.campaignId });
  const save = (m: MapInfo) => put.run({ id: m.id, cid: m.campaignId, exp: m.expiresAt, body: JSON.stringify(m) });
  const drop = (m: MapInfo) => {
    remove.run(m.id);
    dropStrokes.run(m.id);
    rmSync(fileOf(m.id), { force: true });
    look.changed(m.campaignId);
  };
  const sweep = () => {
    for (const r of expired.all(now())) drop(JSON.parse(r.body) as MapInfo);
  };
  const load = (id: string) => {
    sweep();
    const row = get.get(id);
    return row ? (JSON.parse(row.body) as MapInfo) : null;
  };
  const timer = setInterval(sweep, SWEEP_MS);
  timer.unref?.();

  async function upload(req: Request, camp: Campaign, url: URL, u: User) {
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > MAP_MAX_BYTES) return err("Pick a map under 50 MB.", 413);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.length) return err("Choose a PNG or JPEG image.", 400);
    if (bytes.length > MAP_MAX_BYTES) return err("Pick a map under 50 MB.", 413);
    const img = cleanImage(bytes);
    if ("error" in img) return err(img.error, 415);
    const at = now();
    const m: MapInfo = {
      id: crypto.randomUUID(),
      campaignId: camp.id,
      name: mapName(url.searchParams.get("name") ?? ""),
      shared: false,
      type: img.type,
      width: img.width,
      height: img.height,
      bytes: img.data.length,
      createdAt: at,
      expiresAt: expiryFor((url.searchParams.get("keep") ?? "day") as Keep, at),
    };
    await Bun.write(fileOf(m.id), img.data);
    save(m);
    look.changed(camp.id);
    audit(u, m, "Uploaded map", m.expiresAt === null ? "Kept forever" : undefined);
    return Response.json(m);
  }

  async function strokes(req: Request, m: MapInfo, u: User, dm: boolean, sid?: string) {
    const all = strokesOf(m.id);
    if (req.method === "GET" && !sid) return Response.json(all);
    if (req.method === "POST" && !sid) {
      if (all.length >= MAX_STROKES) return err("This map is full. Clear some drawings first.", 409);
      const s = cleanStroke(await req.json().catch(() => null), m, u.id);
      if (!s) return err("This is not a drawing.", 400);
      audit(u, m, "Drew on map");
      return setStrokes(m, [...all.filter((x) => x.id !== s.id), s]);
    }
    if (req.method !== "DELETE") return null;
    if (sid) {
      const s = all.find((x) => x.id === sid);
      if (!s) return Response.json(all);
      if (s.by !== u.id && !dm) return err("You can only remove your own drawings.", 403);
      audit(u, m, "Removed a line");
      return setStrokes(
        m,
        all.filter((x) => x !== s),
      );
    }
    const everyone = new URL(req.url).searchParams.get("who") === "all";
    if (everyone && !dm) return err("Only the DM can clear every drawing.", 403);
    audit(u, m, everyone ? "Cleared every drawing" : "Cleared their drawings");
    return setStrokes(m, everyone ? [] : all.filter((x) => x.by !== u.id));
  }

  return {
    sweep,
    async route(req: Request, path: string, u: User): Promise<Response | null> {
      const url = new URL(req.url);
      const list = path.match(/^\/api\/campaigns\/([^/]+)\/maps$/);
      if (list) {
        const camp = look.campaign(decodeURIComponent(list[1]!));
        if (!camp || !inCampaign(u, camp, look.characters())) return err("You are not in this campaign.", 403);
        if (req.method === "POST") return isDm(u, camp) ? upload(req, camp, url, u) : err("Only the DM can add maps.", 403);
        if (req.method !== "GET") return null;
        sweep();
        const all = byCampaign.all(camp.id).map((r) => JSON.parse(r.body) as MapInfo);
        const seen = isDm(u, camp) ? all : all.filter((m) => m.shared);
        return Response.json(seen.sort((a, b) => b.createdAt - a.createdAt));
      }
      const one = path.match(/^\/api\/maps\/([\w-]+)(\/image|\/strokes(?:\/([\w-]+))?)?$/);
      if (!one) return null;
      const m = load(one[1]!);
      const camp = m && look.campaign(m.campaignId);
      if (!m || !camp || !inCampaign(u, camp, look.characters())) return err("This map is gone.", 404);
      const dm = isDm(u, camp);
      if (one[2]?.startsWith("/strokes")) {
        if (!dm && !m.shared) return err("This map is gone.", 404);
        return strokes(req, m, u, dm, one[3]);
      }
      if (one[2]) {
        if (req.method !== "GET") return null;
        if (!dm && !m.shared) return err("This map is gone.", 404);
        return new Response(Bun.file(fileOf(m.id)), {
          headers: {
            "content-type": m.type,
            "content-disposition": "inline",
            "x-content-type-options": "nosniff",
            "content-security-policy": "default-src 'none'; sandbox",
            "cache-control": "private, max-age=3600",
          },
        });
      }
      if (!dm) return err("Only the DM can change maps.", 403);
      if (req.method === "PATCH") {
        const body = (await req.json().catch(() => null)) as { name?: unknown; shared?: unknown; keep?: unknown } | null;
        if (!body) return err("This is not a map change.", 400);
        const next = { ...m };
        if (typeof body.name === "string") next.name = mapName(body.name);
        if (typeof body.shared === "boolean") next.shared = body.shared;
        if (typeof body.keep === "string") next.expiresAt = expiryFor(body.keep as Keep, now());
        save(next);
        look.changed(m.campaignId);
        const parts = [
          next.name !== m.name && `Renamed from ${m.name}`,
          next.shared !== m.shared && (next.shared ? "Shared with players" : "Hidden from players"),
          next.expiresAt !== m.expiresAt && (next.expiresAt === null ? "Kept forever" : "Changed how long it is kept"),
        ].filter(Boolean);
        if (parts.length) audit(u, next, "Changed map", parts.join(". "));
        return Response.json(next);
      }
      if (req.method === "DELETE") {
        drop(m);
        audit(u, m, "Deleted map");
        return Response.json({ ok: true });
      }
      return null;
    },
  };
}
