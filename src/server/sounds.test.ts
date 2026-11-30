import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { soundStore } from "./sounds";
import type { Campaign, Character } from "../model/types";

const dm = { id: "dm", name: "Dee", admin: false };
const admin = { id: "boss", name: "Ada", admin: true };
const pat = { id: "pat", name: "Pat", admin: false };
const out = { id: "out", name: "Out", admin: false };
const camp: Campaign = { id: "c1", name: "Keep", dm: "dm", members: ["x"], updatedAt: 1 };
const chars = [{ id: "x", owner: "pat" }] as Character[];
const store = soundStore(new Database(":memory:"), { campaign: (id) => (id === "c1" ? camp : null), characters: () => chars });
const path = "/api/campaigns/c1/sound";
const call = (u: typeof dm, method: string, body?: Uint8Array<ArrayBuffer>, type = "audio/mpeg") =>
  store.route(new Request(`http://x${path}`, { method, body, headers: { "content-type": type } }), path, u);

test("only admins upload, and only audio under 1 MB", async () => {
  expect((await call(pat, "PUT", new Uint8Array([1, 2])))!.status).toBe(403);
  expect((await call(dm, "PUT", new Uint8Array([1, 2])))!.status).toBe(403);
  expect((await call(admin, "PUT", new Uint8Array([1, 2]), "text/plain"))!.status).toBe(400);
  expect((await call(admin, "PUT", new Uint8Array(1_000_001)))!.status).toBe(413);
  expect((await call(admin, "PUT", new Uint8Array([1, 2, 3])))!.status).toBe(200);
});

test("players in the campaign hear it and outsiders do not", async () => {
  const res = await call(pat, "GET");
  expect(res!.headers.get("content-type")).toBe("audio/mpeg");
  expect([...new Uint8Array(await res!.arrayBuffer())]).toEqual([1, 2, 3]);
  expect((await call(out, "GET"))!.status).toBe(403);
});

test("each effect keeps its own sound beside the original one", async () => {
  const effect = "/api/campaigns/c1/sound/e7";
  const req = (method: string, body?: Uint8Array<ArrayBuffer>) =>
    store.route(new Request(`http://x${effect}`, { method, body, headers: { "content-type": "audio/ogg" } }), effect, method === "GET" ? pat : admin);
  expect((await req("PUT", new Uint8Array([9])))!.status).toBe(200);
  expect([...new Uint8Array(await (await req("GET"))!.arrayBuffer())]).toEqual([9]);
  expect([...new Uint8Array(await (await call(pat, "GET"))!.arrayBuffer())]).toEqual([1, 2, 3]);
});

test("an admin removes it", async () => {
  expect((await call(admin, "DELETE"))!.status).toBe(200);
  expect((await call(pat, "GET"))!.status).toBe(404);
});
