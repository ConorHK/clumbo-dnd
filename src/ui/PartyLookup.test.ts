import { expect, test } from "bun:test";
import { matches } from "./PartyLookup";

const labels = (q: string) => matches(q).map((s) => s.label);

test("stat search finds skills, passives and everyday words", () => {
  expect(labels("perception").slice(0, 2).sort()).toEqual(["Passive Perception", "Perception check"]);
  expect(labels("passive perc")[0]).toBe("Passive Perception");
  expect(labels("notice")).toContain("Passive Perception");
  expect(labels("dex save")).toEqual(["Dexterity save"]);
  expect(labels("armor")).toContain("Armor Class");
  expect(labels("")).toEqual([]);
});
