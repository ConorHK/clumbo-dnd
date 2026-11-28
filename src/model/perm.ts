import type { Campaign, Character, LibraryItem } from "./types";

export interface User {
  id: string;
  name: string;
  admin: boolean;
}

const dmOf = (u: User, campaigns: Campaign[], charId: string) =>
  campaigns.some((c) => c.dm === u.id && c.members.includes(charId));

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
