import { expect, test } from "bun:test";
import { saveBonus } from "./rules";
import type { Character } from "./types";

test("Aura of Protection adds the Charisma modifier to every save", () => {
  const maria = {
    level: 6,
    abilities: { str: 16, dex: 10, con: 15, int: 8, wis: 10, cha: 15 },
    saveProfs: ["wis", "cha"],
    features: [{ name: "Aura of Protection", source: "Paladin", text: "" }],
  } as unknown as Character;
  expect(["str", "dex", "con", "int", "wis", "cha"].map((a) => saveBonus(maria, a as "str"))).toEqual([5, 2, 4, 1, 5, 7]);
  expect(saveBonus({ ...maria, features: [] }, "cha")).toBe(5);
});
