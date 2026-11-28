import { expect, test } from "bun:test";
import type { ContentPack } from "./content";
import { applyLevel, averageHp, classFor, featuresAt, grantsAsi, subclassesFor } from "./progression";
import { buildCharacter, finalScores, type Draft } from "./create";
import { sample } from "./sample";
import { featureOptions } from "./options";
import { ridersFor } from "./riders";
import { derive } from "./reduce";

const pack = (await Bun.file(`${import.meta.dir}/../../public/packs/srd-5.2.json`).json()) as ContentPack;
const packs = [pack];
const ranger = classFor(packs, "Ranger")!;

test("Clumbo levels from Ranger 6 to 7", () => {
  const next = applyLevel(sample, packs, ranger, { hp: averageHp(ranger.hitDie, sample.abilities.con) });
  expect(next.level).toBe(7);
  expect(next.maxHp).toBe(sample.maxHp + 7);
  expect(next.rev).toBe((sample.rev ?? 0) + 1);
  expect(next.slots).toEqual(ranger.levels[6]!.slots);
  expect(next.preparedMax).toBe(ranger.levels[6]!.prepared);
  expect(next.features.length).toBeGreaterThan(sample.features.length);
});

test("subclass is offered at its level and adds its features", () => {
  const subs = subclassesFor(packs, ranger);
  expect(subs.length).toBeGreaterThan(0);
  const at3 = featuresAt(packs, ranger, ranger.subclassLevel, subs[0]!.name);
  expect(at3.some((f) => f.subclass === subs[0]!.name)).toBe(true);
});

test("ability score improvement raises HP for past levels when Constitution's modifier rises", () => {
  const asiLevel = ranger.levels.find((l) => grantsAsi(featuresAt(packs, ranger, l.level)))!.level;
  const c = { ...sample, level: asiLevel - 1, abilities: { ...sample.abilities, con: 13 } };
  const next = applyLevel(c, packs, ranger, { hp: 6, asi: { con: 1 } });
  expect(next.abilities.con).toBe(14);
  expect(next.maxHp).toBe(c.maxHp + 6 + (asiLevel - 1));
});

test("builds a level 1 Wizard from the pack", () => {
  const wizard = classFor(packs, "Wizard")!;
  const species = pack.species![0]!;
  const bg = pack.backgrounds![0]!;
  const d: Draft = {
    name: "Test Wizard",
    classId: wizard.id,
    speciesId: species.id,
    backgroundId: bg.id,
    lineageId: species.lineages?.[0]?.id,
    scores: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    bonusMode: "threeOnes",
    skills: wizard.skillChoices.from.filter((s) => !bg.skills.includes(s)).slice(0, wizard.skillChoices.count),
  };
  const c = buildCharacter(d, packs, { cls: wizard, species, bg }, { id: "w1", owner: "u1" });
  expect(c.level).toBe(1);
  expect(c.owner).toBe("u1");
  expect(c.abilities).toEqual(finalScores(d, bg));
  expect(c.maxHp).toBe(wizard.hitDie + Math.floor((c.abilities.con - 10) / 2));
  expect(c.spellcasting).toBe("int");
  expect(c.slots).toEqual(wizard.levels[0]!.slots);
  expect(c.skillProfs.length).toBe(new Set([...bg.skills, ...d.skills]).size);
  expect(c.items.length).toBe(wizard.startingEquipment.length + bg.equipment.length);
});

test("level 7 drops the subclass marker and adds the Hunter feature", () => {
  const next = applyLevel(sample, packs, ranger, { hp: 7 });
  const added = next.features.slice(sample.features.length).map((f) => f.name);
  expect(added.some((n) => /subclass/i.test(n))).toBe(false);
  expect(added).toContain("Defensive Tactics");
});

test("lasting feature choices parse from the text, per-use effects do not", () => {
  const byName = (n: string) => pack.features!.find((f) => f.name === n)!;
  expect(featureOptions(byName("Defensive Tactics").text).options.map((o) => o.name)).toEqual(["Escape the Horde", "Multiattack Defense"]);
  expect(featureOptions(byName("Fast Hands").text).options).toEqual([]);
});

test("level up stores the chosen option", () => {
  const next = applyLevel(sample, packs, ranger, { hp: 7, options: { "Defensive Tactics": "Multiattack Defense" } });
  expect(next.features.find((f) => f.name === "Defensive Tactics")?.choice).toBe("Multiattack Defense");
});

test("a chosen option can be a damage rider", () => {
  const prey = pack.features!.find((f) => f.name === "Hunter's Prey")!;
  const withChoice = (choice: string) => ({
    ...sample,
    features: [{ name: prey.name, source: "Hunter 3", text: prey.text, choice }],
  });
  const state = derive(sample, []);
  expect(ridersFor(withChoice("Colossus Slayer"), state).map((r) => r.name)).toContain("Colossus Slayer");
  expect(ridersFor(withChoice("Horde Breaker"), state).some((r) => r.name === "Horde Breaker")).toBe(false);
});
