import { useEffect, useState } from "react";
import type { Spell } from "./types";

// A content pack bundles rules content from one source; imported expansions use the same shape.
export interface ContentPack {
  id: string;
  name: string;
  attribution: string;
  spells: Spell[];
}

const PACKS = ["/packs/srd-5.1.json"];

let cache: Promise<ContentPack[]> | null = null;

export function loadPacks() {
  cache ??= Promise.all(PACKS.map((url) => fetch(url).then((r) => r.json() as Promise<ContentPack>)));
  return cache;
}

export function usePacks() {
  const [packs, setPacks] = useState<ContentPack[] | null>(null);
  useEffect(() => {
    loadPacks().then(setPacks, () => setPacks([]));
  }, []);
  return packs;
}

export function spellsFor(packs: ContentPack[], className: string | null, maxLevel: number) {
  const cls = className?.toLowerCase();
  return packs
    .flatMap((p) => p.spells)
    .filter((s) => s.level <= maxLevel && (!cls || s.classes?.some((c) => c.toLowerCase() === cls)))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}
