import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../model/db";
import { usePacks } from "../model/content";

export function useCampaignPacks(charId?: string, campaignId?: string) {
  const campaigns = useLiveQuery(() => db.campaigns.toArray(), []) ?? [];
  const ids = campaigns
    .filter((x) => !x.deleted && (x.id === campaignId || (!!charId && x.members.includes(charId))))
    .flatMap((x) => x.packs ?? []);
  return usePacks(ids);
}
