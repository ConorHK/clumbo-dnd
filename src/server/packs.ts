import type { Database } from "bun:sqlite";
import type { ContentPack } from "../model/content";
import type { User } from "../model/perm";

export interface PackInfo {
  id: string;
  name: string;
  attribution: string;
  counts: Record<string, number>;
  uploadedBy: string;
}

const LISTS = ["spells", "classes", "subclasses", "features", "species", "backgrounds", "feats"] as const;
const MAX_BYTES = 20_000_000;

// Uploaded rules packs, shared by the whole instance; campaigns pick which ones apply.
export function packStore(db: Database) {
  db.exec("create table if not exists packs (id text primary key, body text not null, info text not null, uploaded_by text not null)");
  const list = db.query<{ info: string }, []>("select info from packs order by id");
  const get = db.query<{ body: string; uploaded_by: string }, [string]>("select body, uploaded_by from packs where id = ?");
  const put = db.query("insert or replace into packs (id, body, info, uploaded_by) values ($id, $body, $info, $by)");
  const remove = db.query("delete from packs where id = ?");

  function check(raw: unknown): ContentPack | string {
    if (!raw || typeof raw !== "object") return "This file is not a pack.";
    const p = raw as Partial<ContentPack>;
    if (typeof p.id !== "string" || !/^[a-z0-9-]{2,60}$/.test(p.id)) return "Pack id must be lowercase letters, digits and dashes.";
    if (p.id.startsWith("srd")) return "Pack ids starting with srd are reserved.";
    if (typeof p.name !== "string" || !p.name.trim()) return "Pack needs a name.";
    if (typeof p.attribution !== "string") return "Pack needs an attribution line.";
    if (!Array.isArray(p.spells)) return "Pack needs a spells list, even an empty one.";
    for (const k of LISTS) if (p[k] !== undefined && !Array.isArray(p[k])) return `${k} must be a list.`;
    for (const s of p.spells) {
      if (!s || typeof s.id !== "string" || typeof s.name !== "string" || typeof s.level !== "number") {
        return "Every spell needs an id, a name and a level.";
      }
    }
    return p as ContentPack;
  }

  return {
    async route(req: Request, path: string, user: User, isDm: boolean): Promise<Response | null> {
      if (path === "/api/packs" && req.method === "GET") return Response.json(list.all().map((r) => JSON.parse(r.info) as PackInfo));
      if (path === "/api/packs" && req.method === "POST") {
        if (!isDm) return Response.json({ error: "Only a DM or admin can upload packs." }, { status: 403 });
        const text = await req.text();
        if (text.length > MAX_BYTES) return Response.json({ error: "This pack is over 20 MB." }, { status: 413 });
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          return Response.json({ error: "This file is not valid JSON." }, { status: 400 });
        }
        const pack = check(parsed);
        if (typeof pack === "string") return Response.json({ error: pack }, { status: 400 });
        const cur = get.get(pack.id);
        if (cur && cur.uploaded_by !== user.id && !user.admin) {
          return Response.json({ error: "Someone else uploaded this pack. Ask an admin to replace it." }, { status: 403 });
        }
        const counts = Object.fromEntries(LISTS.map((k) => [k, pack[k]?.length ?? 0]).filter(([, n]) => n));
        const info: PackInfo = { id: pack.id, name: pack.name, attribution: pack.attribution, counts, uploadedBy: user.id };
        put.run({ id: pack.id, body: text, info: JSON.stringify(info), by: cur?.uploaded_by ?? user.id });
        return Response.json(info);
      }
      const m = path.match(/^\/api\/packs\/([a-z0-9-]+)$/);
      if (!m) return null;
      const cur = get.get(m[1]!);
      if (!cur) return Response.json({ error: "No such pack." }, { status: 404 });
      if (req.method === "GET") return new Response(cur.body, { headers: { "content-type": "application/json" } });
      if (req.method === "DELETE") {
        if (cur.uploaded_by !== user.id && !user.admin) return Response.json({ error: "Only an admin or the uploader can delete it." }, { status: 403 });
        remove.run(m[1]!);
        return Response.json({ ok: true });
      }
      return null;
    },
  };
}
