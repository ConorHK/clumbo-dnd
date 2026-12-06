import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import type { Server } from "bun";
import type { SyncRequest } from "./src/model/types";
import { importPdf, readPacks } from "./src/import/ddb-pdf";
import { authConfigFromEnv, createAuth } from "./src/server/auth";
import { docStore } from "./src/server/docs";
import { packStore } from "./src/server/packs";
import { encounterStore } from "./src/server/encounters";
import { soundStore } from "./src/server/sounds";
import { mapStore } from "./src/server/maps";
import { auditStore } from "./src/server/audit";
import { err } from "./src/server/http";
import type { ContentPack } from "./src/model/content";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8123);
const dataDir = process.env.DATA_DIR ?? "data";

mkdirSync(dataDir, { recursive: true });
const db = new Database(`${dataDir}/clumbo.sqlite`, { create: true, strict: true });
db.exec("pragma journal_mode = wal");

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

function openStream() {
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
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache" } });
}

async function importRoute(req: Request) {
  const data = new Uint8Array(await req.arrayBuffer());
  if (!data.length) return err("Choose a PDF to upload.", 400);
  if (data.length > 20_000_000) return err("This PDF is over 20 MB.", 413);
  try {
    return Response.json(await importPdf(data, await readPacks()));
  } catch (e) {
    return err(e instanceof Error ? e.message : "Could not read this PDF.", 422);
  }
}

let srdPacks: Promise<ContentPack[]> | null = null;
const builtInPacks = () =>
  (srdPacks ??= (async () => {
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

const audit = auditStore(db);
const auth = createAuth(db, authConfigFromEnv(), audit.log);
const docs = docStore(db, (cursor) => broadcast(`data: ${cursor}\n\n`), audit.log, auth.nameOf);
const packs = packStore(db, builtInPacks, audit.log);
const sounds = soundStore(db, docs, audit.log);
const encounters = encounterStore(db, { ...docs, changed: (id) => broadcast(`event: encounter\ndata: ${id}\n\n`) }, audit.log);
const maps = mapStore(db, `${dataDir}/maps`, { ...docs, changed: (id) => broadcast(`event: maps\ndata: ${id}\n\n`), audit: audit.log });
if (auth.mode === "none") console.warn("No sign-in configured: set OIDC_ISSUER and OIDC_CLIENT_ID, or AUTH_DEV=1 for local use.");

async function api(req: Request, path: string, server: Server<undefined>) {
  const authed = await auth.route(req, path);
  if (authed) return authed;
  const user = auth.userOf(req);
  if (!user) return err("Sign in first.", 401);
  if (path === "/api/import/pdf" && req.method === "POST") return importRoute(req);
  const audited = audit.route(req, path, user);
  if (audited) return audited;
  if (path.startsWith("/api/packs")) {
    const dmAnywhere = user.admin || docs.campaigns().some((c) => !c.deleted && c.dm === user.id);
    const res = await packs.route(req, path, user, dmAnywhere);
    if (res) return res;
  }
  if (path.startsWith("/api/encounters/") || path.startsWith("/api/campaigns/") || path.startsWith("/api/maps/")) {
    const res = (await sounds.route(req, path, user)) ?? (await maps.route(req, path, user)) ?? (await encounters.route(req, path, user));
    if (res) return res;
  }
  if (path === "/api/sync" && req.method === "POST") return Response.json(docs.sync(user, (await req.json()) as SyncRequest));
  if (path === "/api/stream") {
    server.timeout(req, 0);
    return openStream();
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
    return new Response((await file.exists()) && path !== "/" ? file : Bun.file("dist/index.html"));
  },
});

console.log(`listening on http://${host}:${port}`);
