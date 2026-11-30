import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import type { Server } from "bun";
import type { Campaign, Character, LibraryItem, SyncRequest, SyncResponse, WireEvent } from "./src/model/types";
import { importPdf, readPacks } from "./src/import/ddb-pdf";
import { authConfigFromEnv, createAuth } from "./src/server/auth";
import { packStore } from "./src/server/packs";
import { encounterStore } from "./src/server/encounters";
import { soundStore } from "./src/server/sounds";
import type { ContentPack } from "./src/model/content";
import { canEditCharacter, canEditLibrary, canEditParty, canSetOwner, isDm, joinedMembers, visibleTo, type User } from "./src/model/perm";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8123);
const dataDir = process.env.DATA_DIR ?? "data";

mkdirSync(dataDir, { recursive: true });
const db = new Database(`${dataDir}/clumbo.sqlite`, { create: true, strict: true });
db.exec("pragma journal_mode = wal");
db.exec(`
  create table if not exists characters (id text primary key, body text not null, seq integer not null);
  create table if not exists library (id text primary key, body text not null, seq integer not null);
  create table if not exists campaigns (id text primary key, body text not null, seq integer not null);
  create table if not exists events (
    id text primary key,
    char_id text not null,
    ts integer not null,
    ev text not null,
    deleted integer not null default 0,
    seq integer not null
  );
  create index if not exists events_seq on events(seq);
  create table if not exists meta (k text primary key, v integer not null);
  insert or ignore into meta values ('seq', 0);
`);

const bump = db.query<{ v: number }, []>("update meta set v = v + 1 where k = 'seq' returning v");
const head = db.query<{ v: number }, []>("select v from meta where k = 'seq'");
const putChar = db.query(
  `insert into characters (id, body, seq) values ($id, $body, $seq)
   on conflict(id) do update set body = excluded.body, seq = excluded.seq
   where coalesce(json_extract(excluded.body, '$.rev'), 0) > coalesce(json_extract(characters.body, '$.rev'), 0)`,
);
// Deletion only moves 0 -> 1, so an undo can never be revived by a stale client.
const putEvent = db.query(`
  insert into events (id, char_id, ts, ev, deleted, seq) values ($id, $charId, $ts, $ev, $deleted, $seq)
  on conflict(id) do update set deleted = excluded.deleted, seq = excluded.seq
  where events.deleted < excluded.deleted
`);
const charsSince = db.query<{ body: string }, [number]>("select body from characters where seq > ?");
// Shared documents keep whichever copy has the newest updatedAt.
function lwwTable(table: "library" | "campaigns") {
  return {
    since: db.query<{ body: string }, [number]>(`select body from ${table} where seq > ?`),
    put: db.query(
      `insert into ${table} (id, body, seq) values ($id, $body, $seq)
       on conflict(id) do update set body = excluded.body, seq = excluded.seq
       where json_extract(excluded.body, '$.updatedAt') > json_extract(${table}.body, '$.updatedAt')`,
    ),
  };
}
const libraryTable = lwwTable("library");
const campaignTable = lwwTable("campaigns");
const eventsSince = db.query<{ id: string; charId: string; ts: number; ev: string; deleted: 0 | 1 }, [number]>(
  "select id, char_id as charId, ts, ev, deleted from events where seq > ? order by seq",
);

const getChar = db.query<{ body: string }, [string]>("select body from characters where id = ?");
const getCampaign = db.query<{ body: string }, [string]>("select body from campaigns where id = ?");
const getLibrary = db.query<{ body: string }, [string]>("select body from library where id = ?");
const allCampaigns = db.query<{ body: string }, []>("select body from campaigns");
const allChars = db.query<{ body: string }, []>("select body from characters");
const parse = <T>(row: { body: string } | null) => (row ? (JSON.parse(row.body) as T) : null);

interface Rejected {
  events: string[];
  docs: string[];
}

const write = db.transaction((u: User, req: SyncRequest, rejected: Rejected) => {
  let changed = 0;
  const campaigns = () => allCampaigns.all().map((r) => JSON.parse(r.body) as Campaign);
  const deny = (id: string) => rejected.docs.push(id);

  for (const l of req.library ?? []) {
    const cur = parse<LibraryItem>(getLibrary.get(l.id));
    const camps = campaigns();
    if (!canEditLibrary(u, l, camps) || (cur && !canEditLibrary(u, cur, camps))) deny(l.id);
    else changed += libraryTable.put.run({ id: l.id, body: JSON.stringify(l), seq: bump.get()!.v }).changes;
  }
  for (const c of req.characters ?? []) {
    const cur = parse<Character>(getChar.get(c.id));
    let body = c;
    if (cur) {
      // Clients that never knew the owner keep it rather than clearing it.
      if (body.owner === undefined) body = { ...body, owner: cur.owner };
      const camps = campaigns();
      const ownerOk = body.owner === cur.owner || canSetOwner(u, cur, camps);
      const deleteOk = !!body.deleted === !!cur.deleted || u.admin;
      if (!canEditCharacter(u, cur, camps) || !ownerOk || !deleteOk) {
        deny(c.id);
        continue;
      }
    } else if (!u.admin && c.owner !== u.id) {
      deny(c.id);
      continue;
    }
    changed += putChar.run({ id: c.id, body: JSON.stringify(body), seq: bump.get()!.v }).changes;
  }
  // Campaigns come after characters so a player can create a character and join with it in one sync.
  for (const c of req.campaigns ?? []) {
    const cur = parse<Campaign>(getCampaign.get(c.id));
    let body = c;
    // Only admins delete campaigns or change their DM.
    let ok = cur
      ? isDm(u, cur) && (u.admin || (c.dm === cur.dm && !c.deleted && !cur.deleted))
      : u.admin || (c.dm === u.id && !c.deleted);
    if (!ok && cur) {
      const members = joinedMembers(u, cur, c, (id) => parse<Character>(getChar.get(id))?.owner);
      if (members) {
        body = { ...cur, members, updatedAt: Math.max(c.updatedAt, cur.updatedAt + 1) };
        ok = true;
      }
    }
    // Spell effects belong to admins; anyone else keeps the saved ones.
    if (ok && !u.admin) body = { ...body, effects: cur?.effects, soundAt: cur?.soundAt };
    if (!ok) deny(c.id);
    else changed += campaignTable.put.run({ id: c.id, body: JSON.stringify(body), seq: bump.get()!.v }).changes;
  }
  for (const e of req.events ?? []) {
    const camp = parse<Campaign>(getCampaign.get(e.charId));
    let ok = false;
    if (camp) {
      const members = camp.members.map((m) => parse<Character>(getChar.get(m))).filter((m): m is Character => !!m);
      ok = canEditParty(u, camp, members);
    } else {
      const ch = parse<Character>(getChar.get(e.charId));
      ok = !!ch && canEditCharacter(u, ch, campaigns());
    }
    if (!ok) {
      rejected.events.push(e.id);
      continue;
    }
    changed += putEvent.run({
      id: e.id,
      charId: e.charId,
      ts: e.ts,
      ev: JSON.stringify(e.ev),
      deleted: e.deleted ? 1 : 0,
      seq: bump.get()!.v,
    }).changes;
  }
  return changed;
});

const streams = new Set<ReadableStreamDefaultController<Uint8Array>>();
const enc = new TextEncoder();

function broadcast(msg: string) {
  for (const c of streams) {
    try {
      c.enqueue(enc.encode(msg));
    } catch {
      streams.delete(c);
    }
  }
}

setInterval(() => broadcast(": ping\n\n"), 20000);

async function importRoute(req: Request) {
  const data = new Uint8Array(await req.arrayBuffer());
  if (!data.length) return Response.json({ error: "Choose a PDF to upload." }, { status: 400 });
  if (data.length > 20_000_000) return Response.json({ error: "This PDF is over 20 MB." }, { status: 413 });
  try {
    return Response.json(await importPdf(data, await readPacks()));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Could not read this PDF." }, { status: 422 });
  }
}

const auth = createAuth(db, authConfigFromEnv());
let srdPack: Promise<ContentPack[]> | null = null;
// The built-in SRD pack the app serves, so uploads skip anything it already has.
const builtInPacks = () =>
  (srdPack ??= (async () => {
    const out: ContentPack[] = [];
    for (const name of ["srd-5.2", "srd-5.2-monsters"]) {
      for (const dir of ["public", "dist"]) {
        const f = Bun.file(`${dir}/packs/${name}.json`);
        if (await f.exists()) {
          out.push((await f.json()) as ContentPack);
          break;
        }
      }
    }
    return out;
  })());
const packs = packStore(db, builtInPacks);
const sounds = soundStore(db, {
  campaign: (id) => parse<Campaign>(getCampaign.get(id)),
  characters: () => allChars.all().map((r) => JSON.parse(r.body) as Character),
});
const encounters = encounterStore(db, {
  campaign: (id) => parse<Campaign>(getCampaign.get(id)),
  character: (id) => parse<Character>(getChar.get(id)),
  characters: () => allChars.all().map((r) => JSON.parse(r.body) as Character),
  changed: (id) => broadcast(`event: encounter\ndata: ${id}\n\n`),
});
if (auth.mode === "none") console.warn("No sign-in configured: set OIDC_ISSUER and OIDC_CLIENT_ID, or AUTH_DEV=1 for local use.");

async function api(req: Request, path: string, server: Server<undefined>) {
  const authed = await auth.route(req, path);
  if (authed) return authed;
  const user = auth.userOf(req);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (path === "/api/import/pdf" && req.method === "POST") return importRoute(req);
  if (path.startsWith("/api/packs")) {
    const dmAnywhere = user.admin || allCampaigns.all().some((r) => {
      const c = JSON.parse(r.body) as Campaign;
      return !c.deleted && c.dm === user.id;
    });
    const res = await packs.route(req, path, user, dmAnywhere);
    if (res) return res;
  }
  if (path.startsWith("/api/encounters/") || path.startsWith("/api/campaigns/")) {
    const res = (await sounds.route(req, path, user)) ?? (await encounters.route(req, path, user));
    if (res) return res;
  }
  if (path === "/api/sync" && req.method === "POST") {
    const body = (await req.json()) as SyncRequest;
    const rejected = { events: [] as string[], docs: [] as string[] };
    const changed = write(user, body, rejected);
    const vis = visibleTo(
      user,
      allCampaigns.all().map((r) => JSON.parse(r.body) as Campaign),
      allChars.all().map((r) => JSON.parse(r.body) as Character),
    );
    const scope = Bun.hash([...vis.campaigns].sort().join() + "|" + [...vis.characters].sort().join()).toString(36);
    // A changed scope means older documents may have become visible, so send everything visible again.
    const reset = body.scope !== scope;
    const from = reset ? 0 : (body.cursor ?? 0);
    const seesLog = (id: string) => vis.characters.has(id) || vis.campaigns.has(id);
    const seesLib = (l: LibraryItem) => !l.campaignId || vis.campaigns.has(l.campaignId);
    const out: SyncResponse = {
      cursor: head.get()!.v,
      scope,
      reset,
      characters: charsSince.all(from).map((r) => JSON.parse(r.body) as Character).filter((c) => vis.characters.has(c.id)),
      library: libraryTable.since.all(from).map((r) => JSON.parse(r.body) as LibraryItem).filter(seesLib),
      campaigns: campaignTable.since.all(from).map((r) => JSON.parse(r.body) as Campaign).filter((c) => vis.campaigns.has(c.id)),
      events: eventsSince.all(from).filter((r) => seesLog(r.charId)).map((r) => ({ ...r, ev: JSON.parse(r.ev) })),
      rejected,
    };
    // Send the server copy of anything refused so the client can roll back.
    for (const id of rejected.docs) {
      const ch = parse<Character>(getChar.get(id));
      const camp = parse<Campaign>(getCampaign.get(id));
      const lib = parse<LibraryItem>(getLibrary.get(id));
      if (ch && vis.characters.has(id)) out.characters.push(ch);
      if (camp && vis.campaigns.has(id)) out.campaigns.push(camp);
      if (lib && seesLib(lib)) out.library.push(lib);
    }
    if (changed) broadcast(`data: ${out.cursor}\n\n`);
    return Response.json(out);
  }
  if (path === "/api/stream") {
    server.timeout(req, 0);
    let ctl: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        ctl = c;
        streams.add(c);
        c.enqueue(enc.encode(": open\n\n"));
      },
      cancel() {
        streams.delete(ctl);
      },
    });
    return new Response(stream, {
      headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
    });
  }
  return new Response("Not found", { status: 404 });
}

Bun.serve({
  hostname: host,
  port,
  async fetch(req, server) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/api/")) return api(req, path, server);
    const file = Bun.file(`dist${path}`);
    // Unknown paths get the SPA shell so client routes still load.
    return new Response((await file.exists()) && path !== "/" ? file : Bun.file("dist/index.html"));
  },
});

console.log(`listening on http://${host}:${port}`);
