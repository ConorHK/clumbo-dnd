// Generates default portraits with Flux on Cloudflare Workers AI. Needs CF_ACCOUNT_ID and CF_API_TOKEN.
// Usage: bun scripts/gen-portraits.ts <rawDir> [species-class ...]. Existing files are skipped.
import { existsSync, mkdirSync } from "node:fs";

const SPECIES: Record<string, string> = {
  human: "human",
  elf: "elf with long pointed ears",
  dwarf: "stout dwarf with a thick braided beard and round human ears",
  halfling: "halfling, small cheerful folk with curly hair",
  gnome: "gnome with a big nose and bright curious eyes",
  orc: "orc with green skin and small tusks",
  tiefling: "tiefling with red skin and large curved horns",
  dragonborn: "dragonborn, a humanoid dragon with bronze scales, a reptilian snout and horns, no hair",
  goliath: "goliath, a tall grey-skinned giant-kin with dark tattoo markings, bald",
};

const CLASSES: Record<string, string> = {
  barbarian: "barbarian wearing furs and war paint, fierce look",
  bard: "bard with a feathered cap and a colourful doublet",
  cleric: "cleric in white and gold vestments with a holy symbol",
  druid: "druid with a crown of leaves and small antlers, earthy green robes",
  fighter: "fighter in battered steel armor, no helmet",
  monk: "monk in simple orange robes, calm and focused",
  paladin: "paladin in shining silver plate armor with a gold emblem, no helmet",
  ranger: "ranger in a green hooded cloak with a bow over the shoulder",
  rogue: "rogue in dark leather with a hood, sly smile",
  sorcerer: "sorcerer with swirling arcane fire around them, red robes",
  warlock: "warlock in dark purple robes with faintly glowing violet eyes",
  wizard: "wizard in deep blue robes with a pointed hat",
};

const STYLE =
  "Fantasy role-playing game character portrait, head and shoulders, facing the viewer, centered, painterly digital illustration, soft rim lighting, simple muted background, no text, no border";

const { CF_ACCOUNT_ID, CF_API_TOKEN } = process.env;
if (!CF_ACCOUNT_ID || !CF_API_TOKEN) throw new Error("Set CF_ACCOUNT_ID and CF_API_TOKEN.");

async function generate(prompt: string) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST",
    headers: { authorization: `Bearer ${CF_API_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ prompt, steps: 4 }),
  });
  const body = (await res.json()) as { result?: { image?: string }; errors?: { message: string }[] };
  if (!res.ok || !body.result?.image) throw new Error(`${res.status} ${body.errors?.map((e) => e.message).join("; ") ?? "no image"}`);
  return Buffer.from(body.result.image, "base64");
}

const out = process.argv[2]!;
mkdirSync(out, { recursive: true });
const pairs = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(SPECIES).flatMap((s) => Object.keys(CLASSES).map((c) => `${s}-${c}`));
for (const pair of pairs) {
  const [sp, cls] = pair.split("-") as [string, string];
  const file = `${out}/${pair}.jpg`;
  if (existsSync(file)) continue;
  try {
    await Bun.write(file, await generate(`${STYLE}. A ${SPECIES[sp]} ${CLASSES[cls]}.`));
    console.log("made", pair);
  } catch (e) {
    console.log("failed", pair, (e as Error).message);
    if (/limit|quota|429|neuron/i.test((e as Error).message)) process.exit(2);
  }
}
