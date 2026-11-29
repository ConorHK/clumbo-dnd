import { useCallback, useEffect, useState } from "react";
import type { Encounter, EncounterView } from "../model/encounter";
import type { Act } from "../server/encounters";
import type { Item } from "../model/types";

export type EncounterList = { dm: true; encounters: Encounter[] } | { dm: false; encounters: EncounterView[] };

// Encounters come from the server on demand; the stream says when one changed.
export function useEncounters(campaignId: string | undefined) {
  const [list, setList] = useState<EncounterList | null>(null);
  const load = useCallback(() => {
    if (!campaignId) return;
    fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/encounters`)
      .then((r) => (r.ok ? (r.json() as Promise<EncounterList>) : null))
      .then((l) => l && setList(l), () => {});
  }, [campaignId]);
  useEffect(() => {
    load();
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === "*" || id === campaignId) load();
    };
    window.addEventListener("clumbo:encounter", on);
    return () => window.removeEventListener("clumbo:encounter", on);
  }, [load, campaignId]);
  return { list, reload: load };
}

// Applies a change to the newest server copy, redoing it if a player changed the encounter meanwhile.
export async function updateEncounter(base: Encounter, change: (e: Encounter) => Encounter) {
  let cur = base;
  for (let i = 0; i < 4; i++) {
    const res = await fetch(`/api/encounters/${encodeURIComponent(cur.id)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(change(cur)),
    });
    const body = await res.json().catch(() => null);
    if (res.ok) return body as Encounter;
    if (res.status !== 409 || !body) throw new Error(body?.error ?? "Could not save the encounter.");
    cur = body as Encounter;
  }
  throw new Error("Could not save the encounter. Try again.");
}

export async function deleteEncounter(id: string) {
  await fetch(`/api/encounters/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function actOn(encounterId: string, a: Act) {
  const res = await fetch(`/api/encounters/${encodeURIComponent(encounterId)}/act`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(a),
  });
  const body = await res.json().catch(() => ({ error: "Could not reach the server." }));
  if (!res.ok) throw new Error(body.error);
  return body as { item?: Item; gold?: number; view: EncounterView };
}
