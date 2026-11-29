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

const LISTS = ["spells", "classes", "subclasses", "features", "species", "backgrounds", "feats", "monsters", "items"] as const;
const MAX_BYTES = 20_000_000;

type Named = { id?: string; name?: string; className?: string };

// Two entries match on id, or on name; feature names repeat across subclasses, so features match on id only.
const keys = (list: (typeof LISTS)[number], e: Named) => {
  const out = e.id ? [`id:${e.id}`] : [];
  if (list === "subclasses") out.push(`name:${e.className?.toLowerCase()}|${e.name?.toLowerCase()}`);
  else if (list !== "features" && e.name) out.push(`name:${e.name.toLowerCase()}`);
  return out;
};

// Drops entries another pack already provides, and repeats within the pack itself.
export function dedupe(pack: ContentPack, others: ContentPack[]) {
  const skipped: Record<string, string[]> = {};
  for (const k of LISTS) {
    const list = pack[k] as Named[] | undefined;
    if (!list) continue;
    const seen = new Set(others.flatMap((o) => ((o[k] ?? []) as Named[]).flatMap((e) => keys(k, e))));
    const kept = list.filter((e) => {
      const ks = keys(k, e);
      if (ks.some((x) => seen.has(x))) {
        (skipped[k] ??= []).push(e.name ?? e.id ?? "unnamed");
        return false;
      }
      for (const x of ks) seen.add(x);
      return true;
    });
    (pack as unknown as Record<string, Named[]>)[k] = kept;
  }
  return skipped;
}

// Uploaded rules packs, shared by the whole instance; campaigns pick which ones apply.
export function packStore(db: Database, builtIn: () => Promise<ContentPack[]> = async () => []) {
  db.exec("create table if not exists packs (id text primary key, body text not null, info text not null, uploaded_by text not null)");
  const list = db.query<{ info: string }, []>("select info from packs order by id");
  const get = db.query<{ body: string; uploaded_by: string }, [string]>("select body, uploaded_by from packs where id = ?");
  const put = db.query("insert or replace into packs (id, body, info, uploaded_by) values ($id, $body, $info, $by)");
  const remove = db.query("delete from packs where id = ?");
  const all = db.query<{ id: string; body: string }, []>("select id, body from packs");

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
    for (const i of p.items ?? []) {
      if (!i || typeof i.name !== "string" || !i.name.trim()) return "Every item needs a name.";
    }
    for (const m of p.monsters ?? []) {
      if (!m || typeof m.id !== "string" || typeof m.name !== "string" || typeof m.hp !== "number" || typeof m.ac !== "number") {
        return "Every monster needs an id, a name, hit points and armor class.";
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
        const others = [
          ...(await builtIn()),
          ...all.all().filter((r) => r.id !== pack.id).map((r) => JSON.parse(r.body) as ContentPack),
        ];
        const skipped = dedupe(pack, others);
        const counts = Object.fromEntries(LISTS.map((k) => [k, pack[k]?.length ?? 0]).filter(([, n]) => n));
        const info: PackInfo = { id: pack.id, name: pack.name, attribution: pack.attribution, counts, uploadedBy: user.id };
        put.run({ id: pack.id, body: JSON.stringify(pack), info: JSON.stringify(info), by: cur?.uploaded_by ?? user.id });
        return Response.json({ ...info, skipped });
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
