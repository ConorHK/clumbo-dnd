import type { Campaign, Character, LibraryItem } from "./types";

export interface User {
  id: string;
  name: string;
  admin: boolean;
  welcomed?: boolean;
}

const dmOf = (u: User, campaigns: Campaign[], charId: string) =>
  campaigns.some((c) => !c.deleted && c.dm === u.id && c.members.includes(charId));

export const canEditCharacter = (u: User, c: Character, campaigns: Campaign[]) =>
  u.admin || c.owner === u.id || dmOf(u, campaigns, c.id);

export const isDm = (u: User, c: Campaign) => u.admin || c.dm === u.id;

export const canEditParty = (u: User, c: Campaign, characters: Character[]) =>
  isDm(u, c) || characters.some((ch) => c.members.includes(ch.id) && ch.owner === u.id);

export const canEditLibrary = (u: User, item: LibraryItem, campaigns: Campaign[]) => {
  if (u.admin) return true;
  const camp = campaigns.find((c) => c.id === item.campaignId);
  return !!camp && camp.dm === u.id;
};

const ownsMember = (u: User, c: Campaign, ownerOf: (id: string) => string | undefined) => c.members.some((m) => ownerOf(m) === u.id);

// A campaign belongs to its DM and to everyone who plays one of its characters.
export const inCampaign = (u: User, c: Campaign, characters: Character[]) =>
  !c.deleted && (isDm(u, c) || ownsMember(u, c, (id) => characters.find((ch) => ch.id === id)?.owner));

// The DM of a campaign hands its characters to players.
export const canSetOwner = (u: User, c: Character, campaigns: Campaign[]) => u.admin || dmOf(u, campaigns, c.id);

export function visibleTo(u: User, campaigns: Campaign[], characters: Character[]) {
  if (u.admin) return { campaigns: new Set(campaigns.map((c) => c.id)), characters: new Set(characters.map((c) => c.id)) };
  const camps = campaigns.filter((c) => inCampaign(u, c, characters));
  const chars = new Set(characters.filter((c) => c.owner === u.id).map((c) => c.id));
  for (const c of camps) for (const m of c.members) chars.add(m);
  return { campaigns: new Set(camps.map((c) => c.id)), characters: chars };
}

// Players already in a campaign may add more of their own characters to it.
export function joinedMembers(u: User, cur: Campaign, next: Campaign, ownerOf: (id: string) => string | undefined) {
  if (cur.deleted || !ownsMember(u, cur, ownerOf)) return null;
  const added = next.members.filter((m) => !cur.members.includes(m));
  if (!added.length || added.some((m) => ownerOf(m) !== u.id)) return null;
  return [...cur.members, ...added];
}
