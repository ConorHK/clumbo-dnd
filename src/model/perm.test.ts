import { expect, test } from "bun:test";
import { canEditCharacter, canSetOwner, inCampaign, joinedMembers, visibleTo, type User } from "./perm";
import type { Campaign, Character } from "./types";

const ann: User = { id: "ann", name: "Ann", admin: false };
const bob: User = { id: "bob", name: "Bob", admin: false };
const dee: User = { id: "dee", name: "Dee", admin: false };
const camp: Campaign = { id: "c1", name: "Keep", dm: "dee", members: ["x", "a0"], updatedAt: 1 };
const owners: Record<string, string> = { x: "bob", a0: "ann", a1: "ann", b1: "bob", z1: "zed" };
const ownerOf = (id: string) => owners[id];

test("the DM and owners of member characters are in the campaign", () => {
  const chars = [{ id: "x", owner: "bob" }] as Character[];
  expect(inCampaign(bob, camp, chars)).toBe(true);
  expect(inCampaign(dee, camp, chars)).toBe(true);
  expect(inCampaign(ann, { ...camp, players: ["ann"] }, chars)).toBe(false);
  expect(inCampaign({ id: "eve", name: "Eve", admin: false }, camp, chars)).toBe(false);
});

test("players in the campaign add only their own characters", () => {
  expect(joinedMembers(ann, camp, { ...camp, members: ["x", "a0", "a1"] }, ownerOf)).toEqual(["x", "a0", "a1"]);
  expect(joinedMembers(ann, camp, { ...camp, members: ["x", "a0", "b1"] }, ownerOf)).toBeNull();
  const zed: User = { id: "zed", name: "Zed", admin: false };
  expect(joinedMembers(zed, camp, { ...camp, members: ["x", "a0", "z1"] }, ownerOf)).toBeNull();
});

test("the DM hands the campaign's characters to players", () => {
  const x = { id: "x", owner: "dee" } as Character;
  const loose = { id: "loose", owner: "dee" } as Character;
  expect(canSetOwner(dee, x, [camp])).toBe(true);
  expect(canSetOwner(dee, loose, [camp])).toBe(false);
  expect(canSetOwner(bob, x, [camp])).toBe(false);
});

test("players see their campaigns, its characters and their own", () => {
  const other: Campaign = { id: "c2", name: "Far", dm: "dee", members: ["z"], updatedAt: 1 };
  const chars = [
    { id: "x", owner: "bob" },
    { id: "a0", owner: "ann" },
    { id: "a2", owner: "ann" },
    { id: "z", owner: "zed" },
  ] as Character[];
  const v = visibleTo(ann, [camp, other], chars);
  expect([...v.campaigns]).toEqual(["c1"]);
  expect([...v.characters].sort()).toEqual(["a0", "a2", "x"]);
  expect(visibleTo({ ...ann, admin: true }, [camp, other], chars).campaigns.size).toBe(2);
});

test("deleted campaigns hide from players and stop DM rights", () => {
  const gone = { ...camp, deleted: true };
  const chars = [
    { id: "x", owner: "bob" },
    { id: "a0", owner: "ann" },
  ] as Character[];
  expect(inCampaign(ann, gone, chars)).toBe(false);
  expect(visibleTo(ann, [gone], chars).campaigns.size).toBe(0);
  expect(canEditCharacter(dee, chars[0]!, [gone])).toBe(false);
  expect(joinedMembers(ann, gone, { ...gone, members: ["x", "a0", "a1"] }, ownerOf)).toBeNull();
});

test("a join cannot remove members or change other fields", () => {
  expect(joinedMembers(ann, camp, { ...camp, name: "Mine", members: ["a1"] }, ownerOf)).toEqual(["x", "a0", "a1"]);
});
