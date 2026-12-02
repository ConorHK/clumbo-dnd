import { expect, test } from "bun:test";
import { SKILLS, attacksPerAction, saveBonus, skillBonus, spellDamage } from "./rules";
import { resourcesOf } from "./resources";
import type { Character, Spell } from "./types";

test("features with uses per rest become trackable", () => {
  const f = (name: string, text: string) => ({ name, source: "Paladin", text });
  const c = {
    resources: [{ id: "lay-on-hands-healing-pool", name: "Lay On Hands: Healing Pool", max: 30, recharge: "long", text: "From Lay On Hands." }],
    features: [
      f("Lay On Hands", "You have a pool of healing power that replenishes when you finish a Long Rest."),
      f(
        "Channel Divinity",
        "You can use this class's Channel Divinity 2 times per Long Rest, but can regain one expended use after finishing a Short Rest.",
      ),
      f("Healing Hands", "Once per Long Rest as a Magic action, you touch a creature and they regain 3d4 HP."),
      f("Savage Attacker", "Once per turn when you hit a target with a weapon, you can roll the weapon's damage dice twice."),
    ],
  } as unknown as Character;
  expect(resourcesOf(c).map((r) => `${r.name} ${r.max}/${r.recharge}`)).toEqual([
    "Lay On Hands: Healing Pool 30/long",
    "Channel Divinity 2/long",
    "Healing Hands 1/long",
  ]);
});

test("Extra Attack sets attacks per action", () => {
  const withFeatures = (...names: string[]) => ({ features: names.map((name) => ({ name, source: "", text: "" })) }) as unknown as Character;
  expect(attacksPerAction(withFeatures()).count).toBe(1);
  expect(attacksPerAction(withFeatures("Extra Attack")).count).toBe(2);
  expect(attacksPerAction(withFeatures("Extra Attack", "Two Extra Attacks")).count).toBe(3);
  expect(attacksPerAction(withFeatures("Extra Attack (3)")).count).toBe(4);
});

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

test("Jack of All Trades and Thaumaturge raise skills", () => {
  const skill = (id: string) => SKILLS.find((s) => s.id === id)!;
  const bard = {
    level: 6,
    abilities: { str: 8, dex: 14, con: 19, int: 11, wis: 13, cha: 17 },
    skillProfs: ["persuasion"],
    skillExpertise: ["persuasion"],
    features: [{ name: "Jack of All Trades", source: "Bard", text: "" }],
  } as unknown as Character;
  expect(["acrobatics", "performance", "persuasion"].map((s) => skillBonus(bard, skill(s)))).toEqual([3, 4, 9]);
  const cleric = {
    level: 6,
    abilities: { str: 12, dex: 12, con: 16, int: 9, wis: 18, cha: 10 },
    skillProfs: ["arcana"],
    skillExpertise: [],
    features: [{ name: "Thaumaturge", source: "Cleric", text: "" }],
  } as unknown as Character;
  expect(["arcana", "religion", "history"].map((s) => skillBonus(cleric, skill(s)))).toEqual([6, 3, -1]);
  const built = { ...cleric, features: [{ name: "Divine Order", source: "Cleric 1", text: "", choice: "Thaumaturge" }] };
  expect(skillBonus(built, skill("religion"))).toBe(3);
});

test("spell damage scales with character level and slot", () => {
  const c = { level: 6 } as Character;
  const spell = (over: Partial<Spell>) => ({ id: "x", name: "X", level: 0, description: "", ...over }) as Spell;
  expect(spellDamage(c, spell({ damage: "1d10 fire" }), null)).toEqual({ expr: "2d10", type: "fire" });
  expect(spellDamage({ level: 17 } as Character, spell({ damage: "1d10 fire" }), null)?.expr).toBe("4d10");
  expect(spellDamage(c, spell({ damage: "2d10" }), null)?.expr).toBe("2d10");
  expect(spellDamage(c, spell({ damage: "1d10 force", description: "At level 5 the spell creates two beams." }), null)?.expr).toBe("1d10");
  expect(spellDamage(c, spell({ damage: "1d8 cold", description: "A frigid beam of light." }), null)?.expr).toBe("2d8");
  const fireball = spell({ level: 3, damage: "8d6 fire", higherLevel: "The damage increases by 1d6 for each spell slot level above 3." });
  expect(spellDamage(c, fireball, 3)?.expr).toBe("8d6");
  expect(spellDamage(c, fireball, 5)?.expr).toBe("10d6");
  expect(spellDamage(c, spell({ level: 1, damage: "+1d6 force" }), 1)).toBeNull();
});
