import { expect, test } from "bun:test";
import type { ContentPack } from "./content";
import { beastShapes, choicesOf, masteryCount, normalize, picksOf, reminders, swapRule, withPicks, type ChoiceCtx } from "./choices";
import { masteredWeapons } from "./items";
import { sample } from "./sample";
import type { Character, Feature } from "./types";

const pack = (await Bun.file(`${import.meta.dir}/../../public/packs/srd-5.2.json`).json()) as ContentPack;
const beasts = (await Bun.file(`${import.meta.dir}/../../public/packs/srd-5.2-monsters.json`).json()) as ContentPack;
const feature = (name: string, cls?: string): Feature => {
  const f = pack.features!.find((x) => x.name === name && (!cls || x.className === cls))!;
  return { name: f.name, source: f.className, text: f.text };
};
const trait = (name: string): Feature => {
  const t = pack.species!.flatMap((s) => s.traits).find((x) => x.name === name)!;
  return { name: t.name, source: "Species", text: t.text };
};
const as = (className: string, level: number, features: Feature[] = []): Character => ({ ...sample, className, level, features });
const ctx = (c: Character = sample): ChoiceCtx => ({ c, packs: [pack], monsters: beasts.monsters });

test("swap timing comes from the feature text", () => {
  expect(swapRule(feature("Hunter's Prey").text)).toBe("short");
  expect(swapRule(feature("Defensive Tactics").text)).toBe("short");
  expect(swapRule(feature("Weapon Mastery", "Fighter").text)).toBe("long");
  expect(swapRule(feature("Weapon Mastery", "Ranger").text)).toBe("long");
  expect(swapRule(feature("Wild Shape").text)).toBe("long");
  expect(swapRule(feature("Fighting Style", "Fighter").text)).toBe("level");
  expect(swapRule(feature("Fighting Style", "Ranger").text)).toBeUndefined();
  expect(swapRule(feature("Divine Order").text)).toBeUndefined();
  expect(swapRule(trait("Giant Ancestry").text)).toBeUndefined();
});

test("every choosable feature offers real options", () => {
  const names = (f: Feature, c?: Character) => choicesOf(f, ctx(c))?.options.map((o) => o.name);
  expect(names(feature("Fighting Style", "Fighter"))).toEqual(["Archery", "Defense", "Great Weapon Fighting", "Two Weapon Fighting"]);
  expect(names(feature("Fighting Style", "Ranger"))).toContain("Druidic Warrior");
  expect(names(feature("Fighting Style", "Paladin"))).toContain("Blessed Warrior");
  expect(names(trait("Giant Ancestry"))).toHaveLength(6);
  expect(names(trait("Giant Ancestry"))).toContain("Storm's Thunder (Storm Giant)");
  const forms = choicesOf(feature("Wild Shape"), ctx(as("Druid", 2)))!;
  expect(forms).toMatchObject({ multi: true, count: 4 });
  expect(forms.options.map((o) => o.name)).toContain("Wolf");
  expect(forms.options.map((o) => o.name)).not.toContain("Brown Bear");
  expect(beastShapes(8)).toEqual({ count: 8, cr: 1, fly: true });
});

test("weapon mastery counts follow the class tables", () => {
  expect(masteryCount(as("Fighter", 1))).toBe(3);
  expect(masteryCount(as("Fighter", 10))).toBe(5);
  expect(masteryCount(as("Barbarian", 4))).toBe(3);
  expect(masteryCount(as("Ranger", 20))).toBe(2);
});

test("picked weapons replace the ones read from the text", () => {
  const f = sample.features.find((x) => x.name === "Weapon Mastery")!;
  const ch = choicesOf(f, ctx())!;
  expect(picksOf(f, ch, sample).sort()).toEqual(["Club", "Longbow"]);
  const c = { ...sample, features: sample.features.map((x) => (x === f ? withPicks(x, ch, ["Scimitar", "Longsword"]) : x)) };
  expect([...masteredWeapons(c)].sort()).toEqual(["longsword", "scimitar"]);
});

test("imported picks become full features with every option", () => {
  const imported = (name: string): Feature => ({ name, source: "Imported", text: "Only the picked option." });
  expect(normalize(imported("Hunter's Prey: Colossus Slayer"), ctx())).toMatchObject({ name: "Hunter's Prey", choice: "Colossus Slayer" });
  const style = normalize(imported("Fighting Style: Archery"), ctx());
  expect(style).toMatchObject({ name: "Fighting Style", choice: "Archery" });
  expect(choicesOf(style, ctx())).toMatchObject({
    rule: undefined,
    options: expect.arrayContaining([expect.objectContaining({ name: "Druidic Warrior" })]),
  });
  expect(choicesOf(imported("Weapon Mastery"), ctx())?.rule).toBe("long");
  expect(normalize(imported("Giant Ancestry: Fire's Burn"), ctx())).toMatchObject({ choice: "Fire's Burn (Fire Giant)" });
  expect(normalize(imported("Breath Weapon: Fire"), ctx()).name).toBe("Breath Weapon: Fire");
});

test("rests and level ups remind players of every other swap", () => {
  const wizard = as("Wizard", 18, [feature("Spellcasting", "Wizard"), feature("Memorize Spell"), feature("Spell Mastery")]);
  const long = reminders(wizard, "long", ctx(wizard)).map((r) => r.feature);
  expect(long).toEqual(["Spellcasting", "Spellcasting", "Spell Mastery"]);
  const short = reminders(wizard, "short", ctx(wizard));
  expect(short).toHaveLength(1);
  expect(short[0]!.text).toStartWith("You can study your spellbook");
  const warlock = as("Warlock", 5, [feature("Eldritch Invocations"), feature("Pact Magic")]);
  expect(reminders(warlock, "level", ctx(warlock))).toHaveLength(3);
  const fighter = as("Fighter", 3, [feature("Weapon Mastery", "Fighter")]);
  expect(reminders(fighter, "long", ctx(fighter))).toEqual([]);
});
