import { expect, test } from "bun:test";
import { canEditCharacter, inCampaign, joinedMembers, visibleTo, type User } from "./perm";
import type { Campaign, Character } from "./types";

const ann: User = { id: "ann", name: "Ann", admin: false };
const bob: User = { id: "bob", name: "Bob", admin: false };
const camp: Campaign = { id: "c1", name: "Keep", dm: "dee", players: ["ann"], members: ["x"], updatedAt: 1 };
const owners: Record<string, string> = { x: "bob", a1: "ann", b1: "bob" };
const ownerOf = (id: string) => owners[id];

test("assigned players and owners of members are in the campaign", () => {
  const chars = [{ id: "x", owner: "bob" }] as Character[];
  expect(inCampaign(ann, camp, chars)).toBe(true);
  expect(inCampaign(bob, camp, chars)).toBe(true);
  expect(inCampaign({ id: "eve", name: "Eve", admin: false }, camp, chars)).toBe(false);
});

test("players add only their own characters", () => {
  expect(joinedMembers(ann, camp, { ...camp, members: ["x", "a1"] }, ownerOf)).toEqual(["x", "a1"]);
  expect(joinedMembers(ann, camp, { ...camp, members: ["x", "b1"] }, ownerOf)).toBeNull();
  expect(joinedMembers(bob, camp, { ...camp, members: ["x", "b1"] }, ownerOf)).toBeNull();
});

test("players see their campaigns, its characters and their own", () => {
  const other: Campaign = { id: "c2", name: "Far", dm: "dee", members: ["z"], updatedAt: 1 };
  const chars = [{ id: "x", owner: "bob" }, { id: "a2", owner: "ann" }, { id: "z", owner: "zed" }] as Character[];
  const v = visibleTo(ann, [camp, other], chars);
  expect([...v.campaigns]).toEqual(["c1"]);
  expect([...v.characters].sort()).toEqual(["a2", "x"]);
  expect(visibleTo({ ...ann, admin: true }, [camp, other], chars).campaigns.size).toBe(2);
});

test("deleted campaigns hide from players and stop DM rights", () => {
  const gone = { ...camp, deleted: true };
  const chars = [{ id: "x", owner: "bob" }] as Character[];
  expect(inCampaign(ann, gone, chars)).toBe(false);
  expect(visibleTo(ann, [gone], chars).campaigns.size).toBe(0);
  expect(canEditCharacter({ id: "dee", name: "Dee", admin: false }, chars[0]!, [gone])).toBe(false);
  expect(joinedMembers(ann, gone, { ...gone, members: ["x", "a1"] }, ownerOf)).toBeNull();
});

test("a join cannot remove members or change other fields", () => {
  expect(joinedMembers(ann, camp, { ...camp, name: "Mine", players: [], members: ["a1"] }, ownerOf)).toEqual(["x", "a1"]);
});
