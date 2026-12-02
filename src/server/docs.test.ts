import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { docStore } from "./docs";
import type { Campaign, Character, SyncRequest, WireEvent } from "../model/types";
import { sample } from "../model/sample";

const admin = { id: "admin", name: "Ada", admin: true };
const dm = { id: "dm", name: "Dee", admin: false };
const pat = { id: "pat", name: "Pat", admin: false };
const outsider = { id: "out", name: "Out", admin: false };

const cursors: number[] = [];
const store = docStore(new Database(":memory:"), (c) => cursors.push(c));
const send = (u: typeof dm, req: Partial<SyncRequest>) => store.sync(u, { cursor: 0, characters: [], events: [], ...req });

const hero: Character = { ...sample, id: "hero", rev: 1, owner: "pat" };
const camp: Campaign = { id: "camp", name: "Camp", dm: "dm", members: ["hero"], updatedAt: 1 };
const hit: WireEvent = { id: "ev1", charId: "hero", ts: 1, ev: { t: "damage", n: 3 }, deleted: 0 };

test("players create their own characters only", () => {
  expect(send(pat, { characters: [{ ...hero, id: "stolen", owner: "dm" }] }).rejected?.docs).toEqual(["stolen"]);
  expect(send(pat, { characters: [hero] }).rejected?.docs).toEqual([]);
  expect(store.character("hero")?.owner).toBe("pat");
  expect(cursors.length).toBe(1);
});

test("an older revision does not replace a newer one", () => {
  send(pat, { characters: [{ ...hero, rev: 2, name: "Newer" }] });
  send(pat, { characters: [{ ...hero, rev: 1, name: "Older" }] });
  expect(store.character("hero")?.name).toBe("Newer");
});

test("a refused change comes back with the server copy", () => {
  const res = send(outsider, { characters: [{ ...hero, rev: 9, name: "Hacked" }] });
  expect(res.rejected?.docs).toEqual(["hero"]);
  expect(res.characters).toEqual([]);
  expect(store.character("hero")?.name).toBe("Newer");
});

test("only the owner's DM or an admin hands a character over", () => {
  send(dm, { campaigns: [camp] });
  expect(send(pat, { characters: [{ ...hero, rev: 3, owner: "out" }] }).rejected?.docs).toEqual(["hero"]);
  expect(send(dm, { characters: [{ ...hero, rev: 3, owner: "out" }] }).rejected?.docs).toEqual([]);
  expect(send(admin, { characters: [{ ...hero, rev: 4, owner: "pat" }] }).rejected?.docs).toEqual([]);
  expect(store.character("hero")?.owner).toBe("pat");
});

test("a missing owner keeps the saved one", () => {
  const { owner, ...bare } = hero;
  send(pat, { characters: [{ ...bare, rev: 5 }] });
  expect(store.character("hero")?.owner).toBe("pat");
});

test("only admins delete characters and campaigns", () => {
  expect(send(pat, { characters: [{ ...hero, rev: 6, deleted: true }] }).rejected?.docs).toEqual(["hero"]);
  expect(send(dm, { campaigns: [{ ...camp, deleted: true, updatedAt: 5 }] }).rejected?.docs).toEqual(["camp"]);
  expect(store.campaign("camp")?.deleted).toBeUndefined();
});

test("only admins change spell effects", () => {
  const effects = [{ id: "fx", spells: ["Fireball"], confetti: true }];
  send(dm, { campaigns: [{ ...camp, name: "Renamed", effects, updatedAt: 10 }] });
  expect(store.campaign("camp")).toMatchObject({ name: "Renamed" });
  expect(store.campaign("camp")?.effects).toBeUndefined();
  send(admin, { campaigns: [{ ...camp, name: "Renamed", effects, updatedAt: 11 }] });
  expect(store.campaign("camp")?.effects).toEqual(effects);
});

test("a player in the campaign adds only their own characters", () => {
  send(pat, { characters: [{ ...hero, id: "second" }] });
  send(outsider, { characters: [{ ...hero, id: "theirs", owner: "out" }] });
  const cur = store.campaign("camp")!;
  expect(send(pat, { campaigns: [{ ...cur, members: [...cur.members, "theirs"], updatedAt: 20 }] }).rejected?.docs).toEqual(["camp"]);
  expect(send(pat, { campaigns: [{ ...cur, name: "Mine now", members: [...cur.members, "second"], updatedAt: 20 }] }).rejected?.docs).toEqual([]);
  expect(store.campaign("camp")).toMatchObject({ name: "Renamed", members: ["hero", "second"] });
});

test("events need edit rights, and a delete never comes back", () => {
  expect(send(outsider, { events: [hit] }).rejected?.events).toEqual(["ev1"]);
  expect(send(pat, { events: [hit] }).rejected?.events).toEqual([]);
  send(pat, { events: [{ ...hit, deleted: 1 }] });
  send(pat, { events: [hit] });
  expect(send(pat, {}).events.find((e) => e.id === "ev1")?.deleted).toBe(1);
});

test("players see only their campaigns and characters", () => {
  const mine = send(pat, {});
  expect(mine.reset).toBe(true);
  expect(mine.characters.map((c) => c.id).sort()).toEqual(["hero", "second"]);
  expect(mine.campaigns.map((c) => c.id)).toEqual(["camp"]);
  const theirs = send(outsider, {});
  expect(theirs.characters.map((c) => c.id)).toEqual(["theirs"]);
  expect(theirs.campaigns).toEqual([]);
  expect(theirs.events).toEqual([]);
  expect(send(pat, { cursor: mine.cursor, scope: mine.scope })).toMatchObject({ reset: false, characters: [], events: [] });
});

test("an empty owner clears the player, for admins and DMs only", () => {
  expect(send(pat, { characters: [{ ...hero, id: "second", rev: 2, owner: "" }] }).rejected?.docs).toEqual(["second"]);
  expect(send(admin, { characters: [{ ...hero, id: "second", rev: 2, owner: "" }] }).rejected?.docs).toEqual([]);
  expect(store.character("second")).not.toHaveProperty("owner");
});
