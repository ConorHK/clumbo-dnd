import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { encounterStore } from "./encounters";
import { blankMonster, diceOnly, enemiesFrom, playerView, statusOf, type Encounter } from "../model/encounter";
import type { Campaign, Character } from "../model/types";
import { sample } from "../model/sample";

const dm = { id: "dm", name: "Dee", admin: false };
const pat = { id: "pat", name: "Pat", admin: false };
const outsider = { id: "out", name: "Out", admin: false };
const camp: Campaign = { id: "camp", name: "Camp", dm: "dm", players: ["pat"], members: ["ranger", "fighter"], updatedAt: 1 };
const ranger: Character = { ...sample, id: "ranger", name: "Rae", owner: "pat", features: [{ name: "Hunter's Lore", source: "Hunter", text: "" }] };
const fighter: Character = { ...sample, id: "fighter", name: "Fen", owner: "pat", features: [] };
const chars = [ranger, fighter];
const changed: string[] = [];
const store = encounterStore(new Database(":memory:"), {
  campaign: (id) => (id === camp.id ? camp : null),
  character: (id) => chars.find((c) => c.id === id) ?? null,
  characters: () => chars,
  changed: (id) => changed.push(id),
});

const orc = {
  ...blankMonster(),
  id: "orc",
  name: "Orc",
  hp: 15,
  ac: 13,
  resist: ["fire"],
  actions: [{ name: "Greataxe", text: "Melee Attack Roll: +5" }],
};
const [a, b] = enemiesFrom(orc, 2, []);
const enc: Encounter = {
  id: "e1",
  campaignId: "camp",
  name: "Road ambush",
  state: "draft",
  enemies: [
    { ...a!, loot: [{ id: "i1", name: "Greataxe", qty: 1 }], gold: 5 },
    { ...b!, hidden: true },
  ],
  updatedAt: 0,

  marks: [],
};

const call = (u: typeof dm, method: string, path: string, body?: unknown) =>
  store.route(new Request(`http://x${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), path, u);
const list = async (u: typeof dm) =>
  (await (await call(u, "GET", "/api/campaigns/camp/encounters"))!.json()) as { dm: boolean; encounters: Record<string, unknown>[] };
const act = (u: typeof dm, body: unknown) => call(u, "POST", "/api/encounters/e1/act", body);

let saved: Encounter;

test("only the DM saves encounters", async () => {
  expect((await call(pat, "PUT", "/api/encounters/e1", enc))!.status).toBe(403);
  const res = await call(dm, "PUT", "/api/encounters/e1", enc);
  expect(res!.status).toBe(200);
  saved = await res!.json();
  expect(enemiesFrom(orc, 2, []).map((e) => e.name)).toEqual(["Orc 1", "Orc 2"]);
  expect(changed).toContain("camp");
});

test("players see nothing until the encounter opens", async () => {
  expect((await list(pat)).encounters).toEqual([]);
  expect((await call(outsider, "GET", "/api/campaigns/camp/encounters"))!.status).toBe(403);
  saved = await (await call(dm, "PUT", "/api/encounters/e1", { ...saved, state: "open" }))!.json();
});

test("players never receive stats, hidden enemies or loot on the living", async () => {
  const view = (await list(pat)).encounters[0]!;
  const text = JSON.stringify(view);
  expect(text).not.toContain("Greataxe");
  expect(text).not.toContain('"ac"');
  expect(text).not.toContain('"hp"');
  expect(text).not.toContain("fire");
  expect(view.enemies).toHaveLength(1);
  expect(view.enemies).toMatchObject([{ name: "Orc 1", status: "Healthy" }]);
});

test("Hunter's Lore reveals weaknesses only to its owner's characters", async () => {
  expect((await act(pat, { kind: "mark", charId: "fighter", enemyId: a!.id }))!.status).toBe(403);
  expect((await act(outsider, { kind: "mark", charId: "ranger", enemyId: a!.id }))!.status).toBe(403);
  const res = await act(pat, { kind: "mark", charId: "ranger", enemyId: a!.id });
  const { view } = await res!.json();
  expect(view.enemies[0]).toMatchObject({ weaknesses: { resist: ["fire"] }, revealedBy: "Hunter's Lore" });
});

test("a stale DM save is refused with the newer copy", async () => {
  const res = await call(dm, "PUT", "/api/encounters/e1", saved);
  expect(res!.status).toBe(409);
  saved = await res!.json();
  expect(saved.marks).toHaveLength(1);
});

test("loot comes off a defeated enemy once", async () => {
  expect((await act(pat, { kind: "loot", charId: "fighter", enemyId: a!.id, itemId: "i1" }))!.status).toBe(409);
  const cur = (await list(dm)).encounters[0] as unknown as Encounter;
  await call(dm, "PUT", "/api/encounters/e1", { ...cur, enemies: cur.enemies.map((e) => (e.id === a!.id ? { ...e, hp: 0 } : e)) });
  const view = (await list(pat)).encounters[0] as { enemies: { status: string; loot: { name: string }[] }[] };
  expect(view.enemies[0]).toMatchObject({ status: "Defeated", loot: [{ name: "Greataxe" }] });
  const got = await (await act(pat, { kind: "loot", charId: "fighter", enemyId: a!.id, itemId: "i1" }))!.json();
  expect(got.item.name).toBe("Greataxe");
  expect((await act(pat, { kind: "loot", charId: "fighter", enemyId: a!.id, itemId: "i1" }))!.status).toBe(409);
  expect((await (await act(pat, { kind: "loot", charId: "ranger", enemyId: a!.id, gold: true }))!.json()).gold).toBe(5);
});

test("status follows the share of hit points left", () => {
  expect([20, 10, 5, 0].map((hp) => statusOf(hp, 20))).toEqual(["Healthy", "Bloodied", "Near death", "Defeated"]);
});

test("one setting decides what players see about every enemy", () => {
  const [x, y] = enemiesFrom(orc, 2, []);
  const base: Encounter = { ...enc, enemies: [x!, y!] };
  const seen = (e: Encounter) => playerView(e, []).enemies.map((v) => [!!v.status, !!v.type]);
  expect(seen(base)).toEqual([
    [true, true],
    [true, true],
  ]);
  expect(seen({ ...base, shown: { status: false, type: false, weaknesses: false } })).toEqual([
    [false, false],
    [false, false],
  ]);
});

test("monster actions show dice, not averages", () => {
  const text = "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage, plus 2 (1d4) Slashing damage if the attack roll had Advantage.";
  expect(diceOnly(text)).toBe(
    "Melee Attack Roll: +4, reach 5 ft. Hit: 1d6 + 2 Slashing damage, plus 1d4 Slashing damage if the attack roll had Advantage.",
  );
});
