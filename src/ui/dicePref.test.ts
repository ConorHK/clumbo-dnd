import { expect, test } from "bun:test";
import { sumRoll } from "./dicePref";

test("damage parts add up to one roll", () => {
  expect(sumRoll(["1d8+4", "1d8"])).toBe("Roll 2d8, add: 4");
  expect(sumRoll(["2d6+3", "1d6", "1d8"])).toBe("Roll 1d8 + 3d6, add: 3");
  expect(sumRoll(["1d4-1"])).toBe("Roll 1d4, subtract: 1");
  expect(sumRoll(["4"])).toBe("Total: 4");
});
