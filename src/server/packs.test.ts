import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { packStore } from "./packs";

const store = packStore(new Database(":memory:"));
const dm = { id: "dm", name: "Dee", admin: false };
const other = { id: "pat", name: "Pat", admin: false };
const pack = { id: "my-book", name: "My Book", attribution: "Mine", spells: [{ id: "zap", name: "Zap", level: 0 }] };
const post = (body: unknown, user = dm, isDm = true) =>
  store.route(new Request("http://x/api/packs", { method: "POST", body: JSON.stringify(body) }), "/api/packs", user, isDm);

test("only DMs and admins upload", async () => {
  expect((await post(pack, other, false))!.status).toBe(403);
});

test("bad packs are refused with a reason", async () => {
  const res = await post({ ...pack, id: "srd-fake" });
  expect(res!.status).toBe(400);
  expect((await res!.json()).error).toMatch(/reserved/);
  expect((await post({ ...pack, spells: [{ name: "No id" }] }))!.status).toBe(400);
});

test("a good pack is listed and served", async () => {
  const res = await post(pack);
  expect(await res!.json()).toMatchObject({ id: "my-book", counts: { spells: 1 } });
  const list = await (await store.route(new Request("http://x/api/packs"), "/api/packs", other, false))!.json();
  expect(list.map((p: { id: string }) => p.id)).toEqual(["my-book"]);
  const body = await (await store.route(new Request("http://x/api/packs/my-book"), "/api/packs/my-book", other, false))!.json();
  expect(body.spells[0].name).toBe("Zap");
});

test("entries other packs already have are skipped", async () => {
  const srd = { id: "srd", name: "SRD", attribution: "", spells: [{ id: "ice-knife", name: "Ice Knife", level: 1 }] };
  const withSrd = packStore(new Database(":memory:"), async () => [srd as never]);
  const send = (body: unknown) =>
    withSrd.route(new Request("http://x/api/packs", { method: "POST", body: JSON.stringify(body) }), "/api/packs", dm, true);
  const first = await (await send({
    id: "book-a",
    name: "A",
    attribution: "",
    spells: [
      { id: "ice-knife", name: "Ice Knife", level: 1 },
      { id: "frostbite", name: "Frostbite", level: 0 },
      { id: "frost-bite", name: "frostbite", level: 0 },
    ],
  }))!.json();
  expect(first.skipped).toEqual({ spells: ["Ice Knife", "frostbite"] });
  expect(first.counts).toEqual({ spells: 1 });
  const second = await (await send({ id: "book-b", name: "B", attribution: "", spells: [{ id: "frostbite", name: "Frostbite", level: 0 }] }))!.json();
  expect(second.skipped).toEqual({ spells: ["Frostbite"] });
  const again = await (await send({ id: "book-a", name: "A", attribution: "", spells: [{ id: "frostbite", name: "Frostbite", level: 0 }] }))!.json();
  expect(again.skipped).toEqual({});
});

test("only the uploader or an admin replaces or deletes it", async () => {
  expect((await post({ ...pack, name: "Hijack" }, { ...other }, true))!.status).toBe(403);
  const del = (user: typeof dm) => store.route(new Request("http://x/api/packs/my-book", { method: "DELETE" }), "/api/packs/my-book", user, true);
  expect((await del(other))!.status).toBe(403);
  expect((await del(dm))!.status).toBe(200);
});
