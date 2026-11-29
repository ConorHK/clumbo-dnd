import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";

// Longer names come first so a race like "Half-Orc" never matches a shorter key by accident.
const SPECIES = ["dragonborn", "tiefling", "halfling", "goliath", "dwarf", "gnome", "elf", "orc", "human"];
const CLASSES = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];

const find = (text: string, keys: string[], fallback: string) => keys.find((k) => text.toLowerCase().includes(k)) ?? fallback;

export const portraitFor = (race: string, className: string) =>
  `/portraits/${find(race, SPECIES, "human")}-${find(className, CLASSES, "fighter")}.webp`;

export function Bloodied() {
  return (
    <svg viewBox="0 0 64 64" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
      <defs>
        <radialGradient id="bloodied-edge">
          <stop offset="45%" stopColor="#7f0000" stopOpacity="0" />
          <stop offset="100%" stopColor="#5a0000" stopOpacity="0.75" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill="#8b0000" opacity="0.18" />
      <rect width="64" height="64" fill="url(#bloodied-edge)" />
      <g fill="#a10f0f" opacity="0.85">
        <path d="M44 6 q3 9 -1 17 q-1 5 1 9 q-4 -4 -3 -10 q1 -6 3 -16z" />
        <path d="M17 40 q-2 6 1 12 q-4 -3 -4 -7 q0 -3 3 -5z" />
        <circle cx="48" cy="36" r="1.4" />
        <circle cx="12" cy="30" r="1" />
      </g>
    </svg>
  );
}

export const isBloodied = (hp: number, maxHp: number) => maxHp > 0 && hp / maxHp < 0.25;

// Fills a round, relatively positioned frame with the upload or the default portrait.
export function CharacterFace({ c, s }: { c: Character; s: SheetState }) {
  return (
    <>
      <img src={s.portrait ?? portraitFor(c.race, c.className)} alt={c.name} className="size-full object-cover" />
      {isBloodied(s.hp, c.maxHp) && <Bloodied />}
    </>
  );
}
