import { expect, test } from "bun:test";
import { inCampaign, joinedMembers, type User } from "./perm";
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

test("a join cannot remove members or change other fields", () => {
  expect(joinedMembers(ann, camp, { ...camp, name: "Mine", players: [], members: ["a1"] }, ownerOf)).toEqual(["x", "a1"]);
});
