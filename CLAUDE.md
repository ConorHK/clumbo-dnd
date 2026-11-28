# clumbo-dnd

## UI copy

Players include beginners, so every label, hint, tooltip and toast must be direct:

- Say what a thing is or does, or tell the player what to do. "Spend these on a short rest to heal", not "Dice you spend on a short rest to heal".
- No hedged or fallback framing ("for rolls no skill covers", "when no skill fits", "often", "usually"). A hint on every page must not sound like a last resort.
- Short sentences, plain words. Spell out game terms; never show bare abbreviations like AC or DC.
- Explain jargon with a tooltip from `src/model/glossary.ts` instead of inline hint text.

## Testing

Test against the scratch servers, never the live log on port 8123:

```bash
DATA_DIR=<scratch>/testdata PORT=8125 bun server.ts
HOST=127.0.0.1 PORT=8126 API_PORT=8125 bunx vite --bypass-lock
```

## Content packs

Rules content (spells for now) loads from JSON packs in `public/packs/`, shaped as `ContentPack` in `src/model/content.ts`. Imported expansions will use the same shape. Rebuild the SRD pack from the 5e-bits export:

```bash
curl -L -o <scratch>/spells.json https://raw.githubusercontent.com/5e-bits/5e-database/main/src/2014/en/5e-SRD-Spells.json
bun scripts/build-srd.ts <scratch>/spells.json
```

Keep the pack's `attribution` text: SRD 5.1 content is CC BY 4.0 and must credit Wizards of the Coast.
