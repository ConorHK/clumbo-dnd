import { useCallback, useEffect, useState } from "react";
import type { Keep, MapInfo } from "../model/map";

export function useMaps(campaignId: string | undefined) {
  const [maps, setMaps] = useState<MapInfo[] | null>(null);
  const load = useCallback(() => {
    if (!campaignId) return;
    fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/maps`)
      .then((r) => (r.ok ? (r.json() as Promise<MapInfo[]>) : null))
      .then(
        (l) => l && setMaps(l),
        () => {},
      );
  }, [campaignId]);
  useEffect(() => {
    load();
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === "*" || id === campaignId) load();
    };
    window.addEventListener("clumbo:maps", on);
    return () => window.removeEventListener("clumbo:maps", on);
  }, [load, campaignId]);
  return { maps, reload: load };
}

async function call<T>(res: Promise<Response>) {
  const r = await res;
  const body = await r.json().catch(() => ({ error: "Could not reach the server." }));
  if (!r.ok) throw new Error(body.error ?? "Could not save the map.");
  return body as T;
}

export const uploadMap = (campaignId: string, file: File, keep: Keep) =>
  call<MapInfo>(
    fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/maps?${new URLSearchParams({ name: file.name, keep })}`, {
      method: "POST",
      headers: { "content-type": file.type || "application/octet-stream" },
      body: file,
    }),
  );

export const updateMap = (id: string, change: { name?: string; shared?: boolean; keep?: Keep }) =>
  call<MapInfo>(fetch(`/api/maps/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(change) }));

export const deleteMap = (id: string) => call<{ ok: true }>(fetch(`/api/maps/${id}`, { method: "DELETE" }));

export const mapUrl = (m: MapInfo) => `/api/maps/${m.id}/image?v=${m.createdAt}`;
