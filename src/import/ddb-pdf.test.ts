import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { castingTime, importPdf } from "./ddb-pdf";
import type { ContentPack } from "../model/content";

// Point DDB_PDF at a D&D Beyond PDF export to run the Clumbo checks; they skip without it.
const PDF = process.env.DDB_PDF ?? "";
const pack = (await Bun.file(`${import.meta.dir}/../../public/packs/srd-5.1.json`).json()) as ContentPack;

test("castingTime expands D&D Beyond codes", () => {
  expect(castingTime("1A")).toBe("1 action");
  expect(castingTime("1BA")).toBe("1 bonus action");
  expect(castingTime("1R")).toBe("1 reaction");
  expect(castingTime("10M")).toBe("10 minutes");
});

test("importPdf rejects a file that is not a PDF", async () => {
  await expect(importPdf(new TextEncoder().encode("hello"))).rejects.toThrow("Could not read this PDF.");
});

describe.skipIf(!existsSync(PDF))("Clumbo Nuts PDF", async () => {
  // Bun still runs a skipped describe body, so bail before reading the file.
  if (!existsSync(PDF)) return;
  const { character: c, warnings } = await importPdf(new Uint8Array(await Bun.file(PDF).arrayBuffer()), [pack]);

  test("identity", () => {
    expect(c.rev).toBe(1);
    expect(c.id).toMatch(/^[0-9a-f]{32}$/);
    expect(c.name).toBe("Clumbo Nuts");
    expect(c.race).toBe("Human");
    expect(c.className).toBe("Ranger");
    expect(c.subclass).toBe("Hunter");
    expect(c.background).toBe("Custom Background");
    expect(c.level).toBe(6);
  });

  test("abilities, saves and skills", () => {
    expect(c.abilities).toEqual({ str: 13, dex: 19, con: 13, int: 9, wis: 15, cha: 8 });
    expect(c.saveProfs).toEqual(["str", "dex"]);
    expect(c.skillProfs).toEqual(["acrobatics", "animalHandling", "investigation", "nature", "stealth", "survival"]);
    expect(c.skillExpertise).toEqual(["animalHandling"]);
  });

  test("combat numbers", () => {
    expect(c.maxHp).toBe(46);
    expect(c.ac).toBe(17);
    expect(c.initBonus).toBe(3);
    expect(c.speed).toBe(40);
    expect(c.otherSpeeds).toEqual(["40 ft climb", "40 ft swim"]);
    expect(c.hitDie).toBe(10);
    expect(c.rangedAttackBonus).toBe(2);
  });

  test("spellcasting", () => {
    expect(c.spellcasting).toBe("wis");
    expect(c.slots).toEqual([4, 2]);
    expect(c.preparedMax).toBe(6);
    expect(c.spells.map((s) => s.id).sort()).toEqual(
      ["absorb-elements", "animal-friendship", "cure-wounds", "hunters-mark", "magic-weapon", "silence", "speak-with-animals"],
    );
    const mark = c.spells.find((s) => s.id === "hunters-mark")!;
    expect(mark).toMatchObject({
      level: 1,
      school: "Divination",
      castingTime: "1 bonus action",
      range: "90 ft",
      components: "V",
      duration: "Up to 1 hour",
      concentration: true,
      alwaysPrepared: true,
      freeCast: "hunters-mark",
    });
    expect(mark.description.length).toBeGreaterThan(20);
    expect(c.spells.find((s) => s.id === "silence")).toMatchObject({ level: 2, ritual: true, concentration: true, range: "120 ft" });
    expect(c.spells.find((s) => s.id === "animal-friendship")?.save).toBe("wis");
    expect(warnings).toContain("No description for Absorb Elements.");
  });

  test("attacks", () => {
    expect(c.attacks.map((a) => [a.name, a.bonus, a.damage, a.type, a.range])).toEqual([
      ["Club", 4, "1d4+1", "bludgeoning", "5 ft"],
      ["Longbow", 9, "1d8+4", "piercing", "150/600 ft"],
      ["sword of infidelity", 4, "1d8+1", "slashing", "5 ft"],
      ["Unarmed Strike", 4, "2", "bludgeoning", "5 ft"],
      ["sword of infidelity (2H)", 4, "1d10+2", "slashing", "5 ft"],
    ]);
    const bow = c.items.find((i) => i.name === "Longbow")!;
    expect(c.attacks[1]!.itemId).toBe(bow.id);
  });

  test("inventory and gold", () => {
    expect(c.gold).toBe(207);
    expect(c.items).toHaveLength(26);
    const by = (n: string) => c.items.find((i) => i.name === n);
    expect(by("Rations")).toMatchObject({ qty: 10, weight: 2 });
    expect(by("Serpent Venom")?.qty).toBe(0);
    expect(by("Studded Leather")).toMatchObject({ kind: "armor", armor: { base: 12, type: "light" } });
    expect(by("sword of infidelity")?.weapon).toEqual({ damage: "1d8", damageType: "slashing", versatile: "1d10" });
  });

  test("features, resources, proficiencies and backstory", () => {
    const names = c.features.map((f) => f.name);
    for (const n of ["Favored Enemy", "Deft Explorer", "Extra Attack", "Roving", "Hunter's Lore", "Hunter's Prey: Colossus Slayer", "Alert", "Archery", "Resourceful"]) {
      expect(names).toContain(n);
    }
    expect(names).not.toContain("Spellcasting");
    expect(c.resources).toEqual([expect.objectContaining({ id: "hunters-mark", max: 3, recharge: "long" })]);
    expect(c.proficiencies).toEqual([
      { label: "Armor", items: ["Light", "Medium", "Shields"] },
      { label: "Weapons", items: ["Martial", "Simple"] },
      { label: "Tools", items: ["Monster Harvesting Tools", "Navigator's Tools"] },
      { label: "Languages", items: ["Common", "Elvish", "Giant", "Gnomish", "Goblin"] },
    ]);
    expect(c.backstory).toStartWith("The Last 6 Months\nAfter the defeat of the cult");
    expect(c.backstory).toContain("Mary - tavern owner");
  });
});
