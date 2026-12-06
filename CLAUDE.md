# clumbo-dnd

## UI copy

Players include beginners, so every label, hint, tooltip and toast must be direct:

- Say what a thing is or does, or tell the player what to do. "Spend these on a short rest to heal", not "Dice you spend on a short rest to heal".
- No hedged or fallback framing ("for rolls no skill covers", "when no skill fits", "often", "usually"). A hint on every page must not sound like a last resort.
- Short sentences, plain words. Spell out game terms; never show bare abbreviations like AC or DC.
- Explain jargon with a tooltip from `src/model/glossary.ts` instead of inline hint text.
- An empty list under a card title says "Empty". Add a hint only when it tells the reader where to go next.
- Cut words that add nothing ("once", "goes here", "you can").

## Testing

Test against the scratch servers, never the live log on port 8123:

```bash
AUTH_DEV=1 DATA_DIR=<scratch>/testdata PORT=8125 bun server.ts
HOST=127.0.0.1 PORT=8126 API_PORT=8125 bunx vite --bypass-lock
```

## Lint, format and checks

`nix flake check` runs four checks: treefmt formatting, `biome lint` with warnings as errors, `tsc`, and `bun test`. Run them one at a time in `nix develop`:

```bash
nix fmt
biome lint --error-on-warnings
bunx tsc --noEmit
bun test
```

`biome.json` holds the lint and format rules. The code has no comments, so never add a `biome-ignore` comment: fix the code, or turn the rule off for that file under `overrides` in `biome.json`.

After `bun.lock` changes, reset `outputHash` in `package.nix`: set it to a wrong hash, run `nix build .#default.nodeModules`, and copy the hash it prints.

## Server layout

`server.ts` only wires routes. Each store in `src/server/` owns its tables and permission checks: `docs.ts` (sync of characters, campaigns, library items and events), `auth.ts`, `packs.ts`, `encounters.ts`, `sounds.ts` and `maps.ts`.

`audit.ts` keeps the activity log admins read on the Admin page. Every store passes it the signed-in user for each change the server accepts, never for refused ones, and entries older than 180 days are removed. Character events also store the sender in `events.by`.

Map images live on disk in `$DATA_DIR/maps/`. `images.ts` rebuilds every upload from its PNG chunks or JPEG segments, keeping picture data only, so metadata, GPS tags and trailing payloads never reach players. Maps delete themselves after a day unless the DM keeps them longer. Types the browser shares with the server live in `src/model/`; `src/ui/` never imports from `src/server/`.

## Content packs

Rules content (spells for now) loads from JSON packs in `public/packs/`, shaped as `ContentPack` in `src/model/content.ts`. Imported expansions will use the same shape. Rebuild the SRD pack from the 5e-bits export:

```bash
curl -L -o <scratch>/spells.json https://raw.githubusercontent.com/5e-bits/5e-database/main/src/2014/en/5e-SRD-Spells.json
bun scripts/build-srd.ts <scratch>/spells.json
```

The SRD 5.2 pack (2024 rules: classes, features, subclasses, species, backgrounds, feats and spells) builds from a directory of the 2024 export files:

```bash
for f in Classes Levels Features Subclasses Species Subspecies Traits Backgrounds Feats Spells Equipment Proficiencies; do
  curl -L -o <scratch>/srd52/5e-SRD-$f.json https://raw.githubusercontent.com/5e-bits/5e-database/main/src/2024/en/5e-SRD-$f.json
done
bun scripts/build-srd52.ts <scratch>/srd52
bun test src/model/srd-5.2.test.ts
```

SRD 5.2 monsters live in their own file, `public/packs/srd-5.2-monsters.json`, so player sheets never download them. Rebuild it after fetching `5e-SRD-Monsters.json` into the same directory:

```bash
bun scripts/build-srd52-monsters.ts <scratch>/srd52
```

Keep each pack's `attribution` text: SRD 5.1 and 5.2 content is CC BY 4.0 and must credit Wizards of the Coast.

DMs and admins upload more packs (same `ContentPack` shape, see `public/packs/template.json`) from the DM dashboard's Expansions card. The server stores them in the `packs` table (`src/server/packs.ts`); each campaign lists the ones it switched on in `packs`, and its characters get the SRD plus those. Never commit non-SRD book content to the repo; it lives only in an instance's database.

## Default portraits

`public/portraits/<species>-<class>.webp` are the default portraits, made with Flux on Cloudflare Workers AI (free daily allowance) and shrunk to 256 px WebP. Regenerate one by deleting its raw file and rerunning:

```bash
CF_ACCOUNT_ID=... CF_API_TOKEN=... bun scripts/gen-portraits.ts <scratch>/raw elf-wizard
nix-shell -p imagemagick --run 'magick <scratch>/raw/elf-wizard.jpg -resize 256x256 -quality 80 public/portraits/elf-wizard.webp'
```

## Sign-in and roles

The server needs sign-in configured or it refuses every API call:

- Production: `PUBLIC_URL`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, and `OIDC_CLIENT_SECRET_FILE` (or `OIDC_CLIENT_SECRET`). The redirect URI to register with the provider is `$PUBLIC_URL/api/auth/callback`.
- Local and scratch servers: `AUTH_DEV=1` gives a name-only test sign-in. It only applies when no OIDC issuer is set; never set it on a public server.

The first account to sign in becomes admin. Characters have an `owner`, campaigns a `dm`; `src/model/perm.ts` holds the rules, and the server enforces them in `server.ts`, sending refused changes back so clients roll them back.

## Encounters

DMs build encounters on the DM dashboard. NPC allies are enemies with `ally` set: players see their name, health and conditions, never stats or loot. Encounters live in the server `encounters` table (`src/server/encounters.ts`), outside the sync log: players only ever get `playerView` from `src/model/encounter.ts`, which never includes stats, hit points or hidden enemies. Players write through `POST /api/encounters/:id/act` (loot, Hunter's Lore); DM saves carry the copy's `updatedAt` and get a 409 with the newer copy when a player changed it meanwhile.
