import { expect, test } from "bun:test";
import type { ContentPack } from "./content";
import { ITEM_CATALOG } from "./items";

const pack = (await Bun.file(`${import.meta.dir}/../../public/packs/srd-5.2.json`).json()) as ContentPack;
const classes = pack.classes ?? [];
const cls = (id: string) => classes.find((c) => c.id === id);

test("pack has the 12 SRD 5.2 classes with 20 levels each", () => {
  expect(classes.length).toBe(12);
  for (const c of classes) expect(c.levels.map((l) => l.level)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
});

test("spell slots match the 2024 class tables", () => {
  const ranger6 = cls("ranger")?.levels[5];
  expect(ranger6?.slots).toEqual([4, 2]);
  expect(ranger6?.prepared).toBe(6);
  expect(cls("wizard")?.levels[0]?.cantrips).toBe(3);
  expect(cls("fighter")?.levels[0]?.slots).toEqual([]);
});

test("every level feature resolves", () => {
  const ids = new Set(pack.features?.map((f) => f.id));
  for (const c of classes) for (const l of c.levels) for (const f of l.features) expect(ids).toContain(f);
});

test("starting weapons and armor match the item catalog", () => {
  const catalog = new Map(ITEM_CATALOG.map((i) => [i.name, i]));
  const gear = [...classes.flatMap((c) => c.startingEquipment), ...(pack.backgrounds ?? []).flatMap((b) => b.equipment)];
  for (const item of gear) {
    const known = catalog.get(item.name);
    if (!known || (item.kind !== "weapon" && item.kind !== "armor")) continue;
    expect({ name: item.name, armor: item.armor, weapon: item.weapon }).toEqual({
      name: known.name,
      armor: known.armor,
      weapon: known.weapon,
    });
  }
});

test("spells name their classes", () => {
  expect(pack.spells.length).toBeGreaterThan(300);
  for (const s of pack.spells) expect(s.classes?.length).toBeGreaterThan(0);
});
