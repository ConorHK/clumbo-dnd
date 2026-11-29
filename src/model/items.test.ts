import { expect, test } from "bun:test";
import { baseOf } from "./items";
import type { ItemTemplate } from "./types";

const sword: ItemTemplate = { name: "Sword of Infidelity", kind: "weapon", weapon: { damage: "1d8", damageType: "slashing", versatile: "1d10" } };

test("named weapons and armor show their base item", () => {
  expect(baseOf(sword)).toBe("Longsword");
  expect(baseOf({ name: "Mithral Half Plate", kind: "armor", armor: { base: 15, type: "medium" } })).toBe("Half Plate");
  expect(baseOf({ name: "Thunk", kind: "weapon", weapon: { damage: "1d12", damageType: "slashing" } })).toBe("Greataxe");
});

test("plain or unclear items show no base", () => {
  expect(baseOf({ name: "Longsword", kind: "weapon", weapon: { damage: "1d8", damageType: "slashing", versatile: "1d10" } })).toBeUndefined();
  expect(baseOf({ ...sword, name: "Second Amendment" })).toBeUndefined();
  expect(baseOf({ name: "Rope", kind: "gear" })).toBeUndefined();
});

test("a chosen base wins over the guess", () => {
  expect(baseOf({ ...sword, name: "Second Amendment", base: "Battleaxe" })).toBe("Battleaxe");
  expect(baseOf({ ...sword, name: "Longsword", base: "Longsword" })).toBeUndefined();
});
