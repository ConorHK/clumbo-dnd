import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveEvents, push, undo } from "../model/db";
import { scheduleSync } from "../model/sync";
import { derive } from "../model/reduce";
import { deriveParty } from "../model/party";
import type { Ev } from "../model/types";
import { useToast } from "./toast";

export function useSendTo() {
  const toast = useToast();
  return (owner: string, ev: Ev, text: string) =>
    push(owner, ev).then((id) => {
      scheduleSync();
      toast({ text, undo: () => undo(id).then(() => scheduleSync()) });
    });
}

export function useMember(id: string) {
  const found = useLiveQuery(() => db.characters.get(id), [id]);
  const c = found?.deleted ? undefined : found;
  const rows = useLiveQuery(() => liveEvents(id), [id]);
  const s = useMemo(
    () =>
      c && rows
        ? derive(
            c,
            rows.map((r) => r.ev),
          )
        : null,
    [c, rows],
  );
  return c && s ? { c, s } : null;
}

export function useParty(campaignId: string) {
  const rows = useLiveQuery(() => liveEvents(campaignId), [campaignId]);
  return useMemo(() => deriveParty((rows ?? []).map((r) => r.ev)), [rows]);
}

export function useCampaign(id: string) {
  return useLiveQuery(() => db.campaigns.get(id).then((c) => c ?? null), [id]);
}
