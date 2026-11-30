import type { ActiveEffect, EffectDef } from "./effects";

export type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha";

export type Skill =
  | "acrobatics"
  | "animalHandling"
  | "arcana"
  | "athletics"
  | "deception"
  | "history"
  | "insight"
  | "intimidation"
  | "investigation"
  | "medicine"
  | "nature"
  | "perception"
  | "performance"
  | "persuasion"
  | "religion"
  | "sleightOfHand"
  | "stealth"
  | "survival";

export interface Spell {
  id: string;
  name: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  concentration?: boolean;
  ritual?: boolean;
  attack?: boolean;
  save?: Ability;
  damage?: string;
  alwaysPrepared?: boolean;
  freeCast?: string;
  description: string;
  higherLevel?: string;
  classes?: string[];
}

export type ArmorType = "light" | "medium" | "heavy";

export interface ArmorStats {
  base: number;
  type: ArmorType;
}

export interface WeaponStats {
  damage: string;
  damageType: string;
  finesse?: boolean;
  ranged?: boolean;
  range?: string;
  versatile?: string;
}

export interface Item {
  id: string;
  name: string;
  qty: number;
  weight?: number;
  equipped?: boolean;
  notes?: string;
  kind?: "gear" | "armor" | "shield" | "weapon";
  base?: string;
  armor?: ArmorStats;
  weapon?: WeaponStats;
  bonus?: number;
  description?: string;
  effect?: EffectDef;
  libraryId?: string;
}

export type ItemTemplate = Omit<Item, "id" | "qty" | "equipped" | "libraryId">;

export interface LibraryItem extends ItemTemplate {
  id: string;
  updatedAt: number;
  campaignId?: string;
  deleted?: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  dm?: string;
  players?: string[];
  members: string[];
  // Ids of uploaded rules packs the DM switched on for this campaign.
  packs?: string[];
  // Set by the first version of spell effects, which had one fire spell sound.
  soundAt?: number;
  effects?: SpellEffect[];
  deleted?: boolean;
  updatedAt: number;
}

// Plays on the caster's screen when they cast one of these spells.
export interface SpellEffect {
  id: string;
  spells: string[];
  confetti: boolean;
  // When the DM last uploaded this effect's sound; missing means none.
  soundAt?: number;
}

export interface Resource {
  id: string;
  name: string;
  text?: string;
  max: number;
  recharge: "short" | "long";
}

export interface Attack {
  name: string;
  itemId?: string;
  bonus: number;
  hitAdj?: number;
  dmgAdj?: number;
  damage: string;
  type: string;
  range: string;
}

export interface Feature {
  name: string;
  source: string;
  text: string;
  choice?: string;
}

export interface Character {
  id: string;
  rev?: number;
  owner?: string;
  deleted?: boolean;
  rangedAttackBonus?: number;
  acFromSheet?: boolean;
  preparedMax?: number;
  prepared?: string[];
  name: string;
  race: string;
  className: string;
  subclass?: string;
  background?: string;
  level: number;
  abilities: Record<Ability, number>;
  saveProfs: Ability[];
  skillProfs: Skill[];
  skillExpertise: Skill[];
  initBonus: number;
  maxHp: number;
  ac: number;
  speed: number;
  otherSpeeds: string[];
  hitDie: number;
  spellcasting?: Ability;
  slots: number[];
  spells: Spell[];
  items: Item[];
  resources: Resource[];
  features: Feature[];
  attacks: Attack[];
  gold: number;
  proficiencies: { label: string; items: string[] }[];
  backstory: string;
}

export type Ev =
  | { t: "damage"; n: number }
  | { t: "heal"; n: number }
  | { t: "temp"; n: number }
  | { t: "slot"; level: number; delta: 1 | -1 }
  | { t: "cast"; spellId: string; slot: number | null; free?: string }
  | { t: "drop" }
  | { t: "resource"; id: string; delta: 1 | -1 }
  | { t: "shortRest"; spent: number; healed: number }
  | { t: "longRest" }
  | { t: "deathSave"; ok: boolean }
  | { t: "itemAdd"; item: Item }
  | { t: "itemQty"; id: string; qty: number }
  | { t: "itemEquip"; id: string; on: boolean; name?: string }
  | { t: "itemUpdate"; item: Item }
  | { t: "itemRemove"; id: string }
  | { t: "gold"; delta: number }
  | { t: "portrait"; data: string }
  | { t: "effectAdd"; effect: ActiveEffect }
  | { t: "effectRemove"; id: string; name: string }
  | { t: "exhaustion"; level: number }
  | { t: "inspiration"; on: boolean }
  | { t: "prepare"; spellId: string; on: boolean }
  | { t: "learn"; spell: Spell }
  | { t: "forget"; spellId: string; name: string }
  | { t: "text"; field: TextField; value: string };

export type TextField = "backstory" | "notes";

export interface WireEvent {
  id: string;
  charId: string;
  ts: number;
  ev: Ev;
  deleted: 0 | 1;
}

export interface LocalEvent extends WireEvent {
  synced: 0 | 1;
}

export interface SyncRequest {
  cursor: number;
  characters: Character[];
  events: WireEvent[];
  library?: LibraryItem[];
  campaigns?: Campaign[];
  scope?: string;
}

export interface SyncResponse {
  scope: string;
  reset?: boolean;
  cursor: number;
  characters: Character[];
  events: WireEvent[];
  library: LibraryItem[];
  campaigns: Campaign[];
  rejected?: { events: string[]; docs: string[] };
}
