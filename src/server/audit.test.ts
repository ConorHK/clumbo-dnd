import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { auditStore } from "./audit";
import { docStore } from "./docs";
import { encounterChange } from "./encounters";
import type { AuditRow } from "../model/audit";
import type { Campaign, Character, SyncRequest, WireEvent } from "../model/types";
import type { Encounter } from "../model/encounter";
import { blankMonster, enemiesFrom } from "../model/encounter";
import { sample } from "../model/sample";

const admin = { id: "admin", name: "Ada", admin: true };
const dm = { id: "dm", name: "Dee", admin: false };
const pat = { id: "pat", name: "Pat", admin: false };
const outsider = { id: "out", name: "Out", admin: false };

let clock = 1_000_000;
const db = new Database(":memory:");
const audit = auditStore(db, () => clock);
const names: Record<string, string> = { pat: "Pat", dm: "Dee" };
const store = docStore(
  db,
  () => {},
  audit.log,
  (id) => names[id],
);
const send = (u: typeof dm, req: Partial<SyncRequest>) => store.sync(u, { cursor: 0, characters: [], events: [], ...req });
const read = async (u: typeof dm, query = "") => {
  const res = audit.route(new Request(`http://x/api/admin/audit${query}`), "/api/admin/audit", u)!;
  return { status: res.status, rows: (res.status === 200 ? await res.json() : []) as AuditRow[] };
};
const latest = async () => (await read(admin)).rows[0]!;

const hero: Character = { ...sample, id: "hero", name: "Rae", rev: 1, owner: "pat" };
const camp: Campaign = { id: "camp", name: "Camp", dm: "dm", players: ["pat"], members: [], updatedAt: 1 };
const hit: WireEvent = { id: "ev1", charId: "hero", ts: 1, ev: { t: "damage", n: 3 }, deleted: 0 };

test("character and party changes log who made them", async () => {
  send(pat, { characters: [hero] });
  expect(await latest()).toMatchObject({ userName: "Pat", action: "Created character", target: "Rae" });
  send(dm, { campaigns: [camp] });
  send(dm, { campaigns: [{ ...camp, members: ["hero"], updatedAt: 2 }] });
  expect(await latest()).toMatchObject({ userName: "Dee", action: "Changed the party", detail: "Added Rae", campaignId: "camp" });
  send(dm, { characters: [{ ...hero, rev: 2, owner: "" }] });
  expect(await latest()).toMatchObject({ action: "Changed character owner", detail: "No player" });
  send(dm, { characters: [{ ...hero, rev: 3, owner: "pat" }] });
  expect(await latest()).toMatchObject({ detail: "Player is now Pat" });
});

test("sheet events log once, with the sender stamped on the event", async () => {
  const before = (await read(admin)).rows.length;
  send(dm, { events: [hit] });
  expect(await latest()).toMatchObject({ userName: "Dee", action: "Changed sheet", target: "Rae", detail: "Took 3 damage", campaignId: "camp" });
  send(dm, { events: [hit] });
  expect((await read(admin)).rows.length).toBe(before + 1);
  expect(db.query<{ by: string }, []>("select by from events where id = 'ev1'").get()?.by).toBe("dm");
  send(dm, { events: [{ ...hit, deleted: 1 }] });
  expect(await latest()).toMatchObject({ action: "Undid", detail: "Took 3 damage" });
});

test("refused changes never reach the log", async () => {
  const before = (await read(admin)).rows.length;
  send(outsider, { characters: [{ ...hero, rev: 9, name: "Hacked" }], events: [{ ...hit, id: "ev2" }] });
  expect((await read(admin)).rows.length).toBe(before);
});

test("only admins read the log, filtered and paged", async () => {
  expect((await read(dm)).status).toBe(403);
  const all = (await read(admin)).rows;
  expect(all.map((r) => r.id)).toEqual([...all.map((r) => r.id)].sort((a, b) => b - a));
  expect((await read(admin, "?user=pat")).rows.every((r) => r.userId === "pat")).toBe(true);
  expect((await read(admin, "?campaign=camp")).rows.every((r) => r.campaignId === "camp")).toBe(true);
  expect((await read(admin, `?before=${all[1]!.id}`)).rows[0]!.id).toBe(all[2]!.id);
});

test("entries older than 180 days are removed", async () => {
  clock += 181 * 86_400_000;
  audit.log(pat, { action: "Signed in", target: "Pat" });
  audit.sweep();
  expect((await read(admin)).rows.map((r) => r.action)).toEqual(["Signed in"]);
});

test("encounter saves summarise what the DM changed", () => {
  const [a, b] = enemiesFrom({ ...blankMonster(), name: "Orc", hp: 15 }, 2, []);
  const base: Encounter = { id: "e", campaignId: "camp", name: "Ambush", state: "open", enemies: [a!, b!], updatedAt: 1, marks: [] };
  expect(encounterChange(null, base).action).toBe("Created encounter");
  expect(encounterChange(base, { ...base, state: "done" }).action).toBe("Ended encounter");
  const hurt = { ...base, enemies: [{ ...a!, hp: 7, conditions: ["Prone"] }, b!], turn: b!.id };
  expect(encounterChange(base, hurt)).toEqual({
    action: "Changed encounter",
    detail: "Orc 1: 15 to 7 hit points. Orc 1 is Prone. Turn: Orc 2",
  });
});
