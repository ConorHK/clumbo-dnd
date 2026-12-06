import type { Database } from "bun:sqlite";
import type { Campaign, Character } from "../model/types";
import { inCampaign, type User } from "../model/perm";
import { err } from "./http";
import type { Audit } from "./audit";

interface Lookup {
  campaign: (id: string) => Campaign | null;
  characters: () => Character[];
}

const MAX_BYTES = 1_000_000;

export function soundStore(db: Database, look: Lookup, audit: Audit = () => {}) {
  db.exec("create table if not exists campaign_sounds (campaign_id text primary key, type text not null, data blob not null)");
  const get = db.query<{ type: string; data: Uint8Array }, [string]>("select type, data from campaign_sounds where campaign_id = ?");
  const put = db.query("insert or replace into campaign_sounds (campaign_id, type, data) values ($id, $type, $data)");
  const remove = db.query("delete from campaign_sounds where campaign_id = ?");

  return {
    async route(req: Request, path: string, u: User): Promise<Response | null> {
      const m = path.match(/^\/api\/campaigns\/([^/]+)\/sound(?:\/([\w-]+))?$/);
      if (!m) return null;
      const camp = look.campaign(decodeURIComponent(m[1]!));
      if (!camp || !inCampaign(u, camp, look.characters())) return err("You are not in this campaign.", 403);
      const key = m[2] ? `${camp.id}/${m[2]}` : camp.id;
      if (req.method === "GET") {
        const row = get.get(key);
        if (!row) return err("No sound yet.", 404);
        return new Response(new Uint8Array(row.data), { headers: { "content-type": row.type, "cache-control": "private, max-age=86400" } });
      }
      if (!u.admin) return err("Only admins can change spell sounds.", 403);
      if (req.method === "PUT") {
        const type = req.headers.get("content-type") ?? "";
        if (!type.startsWith("audio/")) return err("Choose an audio file.", 400);
        const data = new Uint8Array(await req.arrayBuffer());
        if (!data.length) return err("Choose an audio file.", 400);
        if (data.length > MAX_BYTES) return err("Pick a sound under 1 MB.", 413);
        put.run({ id: key, type, data });
        audit(u, { action: "Changed spell sound", target: m[2] ?? "Default sound", campaignId: camp.id });
        return Response.json({ ok: true });
      }
      if (req.method === "DELETE") {
        remove.run(key);
        audit(u, { action: "Removed spell sound", target: m[2] ?? "Default sound", campaignId: camp.id });
        return Response.json({ ok: true });
      }
      return null;
    },
  };
}
