import { expect, test } from "bun:test";
import type { ContentPack } from "./content";
import { featureOptions, swapRule, withOptions } from "./options";
import srd from "../../public/packs/srd-5.2.json";

const pack = srd as unknown as ContentPack;
const textOf = (name: string) => pack.features!.find((f) => f.name === name)!.text;

test("swap rules come from the feature text", () => {
  expect(swapRule(textOf("Hunter's Prey"))).toBe("short");
  expect(swapRule(textOf("Defensive Tactics"))).toBe("short");
  expect(swapRule(textOf("Divine Order"))).toBeUndefined();
  expect(swapRule(textOf("Primal Order"))).toBeUndefined();
});

test("an imported pick becomes the full feature with both options", () => {
  const imported = { name: "Hunter's Prey: Colossus Slayer", source: "Hunter", text: "Your tenacity can wear down even the most resilient foes." };
  const f = withOptions(imported, [pack]);
  expect(f).toMatchObject({ name: "Hunter's Prey", source: "Hunter", choice: "Colossus Slayer" });
  expect(featureOptions(f.text).options.map((o) => o.name)).toEqual(["Colossus Slayer", "Horde Breaker"]);
  expect(withOptions({ name: "Breath Weapon: Fire", source: "Dragonborn", text: "" }, [pack]).name).toBe("Breath Weapon: Fire");
});
