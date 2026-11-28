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
