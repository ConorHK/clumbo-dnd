import { expect, test } from "bun:test";
import { buildIndex, search } from "./search";
import { derive } from "./reduce";
import { sample } from "./sample";

const index = buildIndex(sample, derive(sample, []), () => true);
const top = (q: string, n = 1) =>
  search(index, q)
    .slice(0, n)
    .map((e) => `${e.label}: ${e.kind}`);

test("exact names come first", () => {
  expect(top("insight")).toEqual(["Insight: Skill"]);
  expect(top("stealth")).toEqual(["Stealth: Skill"]);
  expect(top("longbow")[0]).toMatch(/^Longbow/);
});

test("related words find the right row", () => {
  expect(top("lie", 2)).toEqual(expect.arrayContaining(["Insight: Skill", "Deception: Skill"]));
  expect(top("notice")).toEqual(["Perception: Skill"]);
  expect(top("sneak")).toEqual(["Stealth: Skill"]);
  expect(top("ac")).toEqual(["Armor Class: Stat"]);
  expect(top("who goes first")).toEqual(["Initiative: Stat"]);
});

test("one typo still matches", () => {
  expect(top("percepton")).toEqual(["Perception: Skill"]);
});

test("nonsense finds nothing", () => {
  expect(search(index, "zzzqqq")).toEqual([]);
});
