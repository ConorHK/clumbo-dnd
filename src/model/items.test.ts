import { expect, test } from "bun:test";
import { armorClass, baseOf, liveAttack, masteryOf, matchItem, pinAttacks, unarmedDc } from "./items";
import type { Character, Item, ItemTemplate } from "./types";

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

test("stored attacks follow stat changes and keep homebrew extras", () => {
  const maria = {
    level: 6,
    abilities: { str: 15, dex: 10, con: 13, int: 8, wis: 10, cha: 15 },
    items: [{ id: "i3", name: "Weeper", qty: 1, kind: "weapon", weapon: { damage: "2d6", damageType: "slashing" } }],
    attacks: [
      { name: "Weeper", bonus: 6, damage: "2d6+7", type: "slashing", range: "5 ft", itemId: "i3" },
      { name: "Unarmed Strike", bonus: 5, damage: "3", type: "bludgeoning", range: "5 ft" },
      { name: "Fire Bolt", bonus: 5, damage: "1d10", type: "fire", range: "120 ft" },
    ],
  } as unknown as Character;
  const pinned = { ...maria, attacks: pinAttacks(maria) };
  const stronger = { ...pinned, abilities: { ...maria.abilities, str: 16 } };
  const [weeper, unarmed, bolt] = stronger.attacks.map((a) => liveAttack(stronger, stronger.items, a));
  expect([weeper!.bonus, weeper!.damage]).toEqual([7, "2d6+8"]);
  expect([unarmed!.bonus, unarmed!.damage]).toEqual([6, "4"]);
  expect([bolt!.bonus, bolt!.damage]).toEqual([5, "1d10"]);
});

test("a sheet Armor Class already counts the shield", () => {
  const c = { ac: 19, acFromSheet: true, abilities: { dex: 10 } } as unknown as Character;
  const shield = { id: "s", name: "Shield", qty: 1, kind: "shield", equipped: true } as Item;
  expect(armorClass(c, [shield]).total).toBe(19);
  expect(armorClass({ ...c, acFromSheet: false }, [shield]).total).toBe(21);
});

test("weapon mastery comes from the character's features", () => {
  const f = (name: string, text = "") => ({ name, source: "", text });
  const ranger = { features: [f("Weapon Mastery", "Slow (Club, Longbow): when you hit...")] } as unknown as Character;
  const club: Item = { id: "c", name: "Club", qty: 1, kind: "weapon", weapon: { damage: "1d4", damageType: "bludgeoning" } };
  const atk = (name: string) => ({ name, bonus: 0, damage: "1d4", type: "", range: "" });
  expect(masteryOf(ranger, atk("Club"), club)?.name).toBe("Slow");
  expect(masteryOf(ranger, atk("Greatclub"))).toBeUndefined();
  const pasted = { features: [f("Topple (Battleaxe)"), f("Cleave (Greataxe)")] } as unknown as Character;
  const axe: Item = { id: "a", name: "Thor's Fury", base: "Greataxe", qty: 1, kind: "weapon", weapon: { damage: "1d12", damageType: "slashing" } };
  expect(masteryOf(pasted, atk("Thor's Fury"), axe)?.name).toBe("Cleave");
});

test("grapple and shove difficulty uses Strength, or Dexterity for monks", () => {
  const base = { level: 6, abilities: { str: 10, dex: 18, con: 10, int: 10, wis: 10, cha: 10 }, features: [] } as unknown as Character;
  expect(unarmedDc(base)).toBe(11);
  expect(unarmedDc({ ...base, features: [{ name: "Martial Arts", source: "Monk 1", text: "" }] })).toBe(15);
});

test("hand-typed item names find their rules item despite typos", () => {
  const mantle: ItemTemplate = { name: "Nature's Mantle", kind: "gear" };
  const boots: ItemTemplate = { name: "Boots of Elvenkind", kind: "gear" };
  expect(matchItem("Cloak of Natures Mantel", [boots, mantle])).toBe(mantle);
  expect(matchItem("boots of elvenkind", [boots, mantle])).toBe(boots);
  expect(matchItem("Rope", [boots, mantle])).toBeUndefined();
  expect(matchItem("Elixir of Health", [boots, mantle])).toBeUndefined();
});

test("a chosen base wins over the guess", () => {
  expect(baseOf({ ...sword, name: "Second Amendment", base: "Battleaxe" })).toBe("Battleaxe");
  expect(baseOf({ ...sword, name: "Longsword", base: "Longsword" })).toBeUndefined();
});
