import type { Database } from "bun:sqlite";
import type { Campaign, Character } from "../model/types";
import { inCampaign, isDm, type User } from "../model/perm";

interface Lookup {
  campaign: (id: string) => Campaign | null;
  characters: () => Character[];
}

const MAX_BYTES = 1_000_000;
const err = (error: string, status: number) => Response.json({ error }, { status });

// Short sounds for a campaign's spell effects, one per effect. Kept out of the repo like uploaded packs.
export function soundStore(db: Database, look: Lookup) {
  db.exec("create table if not exists campaign_sounds (campaign_id text primary key, type text not null, data blob not null)");
  const get = db.query<{ type: string; data: Uint8Array }, [string]>("select type, data from campaign_sounds where campaign_id = ?");
  const put = db.query("insert or replace into campaign_sounds (campaign_id, type, data) values ($id, $type, $data)");
  const remove = db.query("delete from campaign_sounds where campaign_id = ?");

  return {
    async route(req: Request, path: string, u: User): Promise<Response | null> {
      // The bare /sound path is the single sound from before effects had their own.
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
      if (!isDm(u, camp)) return err("Only the DM can change the sound.", 403);
      if (req.method === "PUT") {
        const type = req.headers.get("content-type") ?? "";
        if (!type.startsWith("audio/")) return err("Choose an audio file.", 400);
        const data = new Uint8Array(await req.arrayBuffer());
        if (!data.length) return err("Choose an audio file.", 400);
        if (data.length > MAX_BYTES) return err("Pick a sound under 1 MB.", 413);
        put.run({ id: key, type, data });
        return Response.json({ ok: true });
      }
      if (req.method === "DELETE") {
        remove.run(key);
        return Response.json({ ok: true });
      }
      return null;
    },
  };
}
