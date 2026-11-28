import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import type { Server } from "bun";
import type { Campaign, Character, LibraryItem, SyncRequest, SyncResponse, WireEvent } from "./src/model/types";
import { importPdf, readPacks } from "./src/import/ddb-pdf";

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

const write = db.transaction((chars: Character[], events: WireEvent[], library: LibraryItem[], campaigns: Campaign[]) => {
  let changed = 0;
  for (const l of library) {
    changed += libraryTable.put.run({ id: l.id, body: JSON.stringify(l), seq: bump.get()!.v }).changes;
  }
  for (const c of campaigns) {
    changed += campaignTable.put.run({ id: c.id, body: JSON.stringify(c), seq: bump.get()!.v }).changes;
  }
  for (const c of chars) {
    changed += putChar.run({ id: c.id, body: JSON.stringify(c), seq: bump.get()!.v }).changes;
  }
  for (const e of events) {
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

async function api(req: Request, path: string, server: Server<undefined>) {
  if (path === "/api/import/pdf" && req.method === "POST") return importRoute(req);
  if (path === "/api/sync" && req.method === "POST") {
    const body = (await req.json()) as SyncRequest;
    const changed = write(body.characters ?? [], body.events ?? [], body.library ?? [], body.campaigns ?? []);
    const out: SyncResponse = {
      cursor: head.get()!.v,
      characters: charsSince.all(body.cursor ?? 0).map((r) => JSON.parse(r.body)),
      library: libraryTable.since.all(body.cursor ?? 0).map((r) => JSON.parse(r.body)),
      campaigns: campaignTable.since.all(body.cursor ?? 0).map((r) => JSON.parse(r.body)),
      events: eventsSince.all(body.cursor ?? 0).map((r) => ({ ...r, ev: JSON.parse(r.ev) })),
    };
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
