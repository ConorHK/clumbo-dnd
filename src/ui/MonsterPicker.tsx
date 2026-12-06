import { useMemo, useState } from "react";
import type { Campaign } from "../model/types";
import type { MonsterData } from "../model/content";
import { useMonsters } from "../model/content";
import { blankMonster } from "../model/encounter";
import { Btn, Sheet } from "./kit";
import { fieldInput } from "./kit";
import { crText } from "./StatBlock";

export function MonsterPicker({
  campaign,
  onAdd,
  onClose,
  ally,
}: {
  campaign: Campaign;
  onAdd: (m: MonsterData, count: number) => void;
  onClose: () => void;
  ally?: boolean;
}) {
  const monsters = useMonsters(campaign.packs);
  const [q, setQ] = useState("");
  const [count, setCount] = useState("1");
  const n = Math.max(1, Math.min(20, Number(count) || 1));
  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (monsters ?? []).filter((m) => words.every((w) => `${m.name} ${m.type}`.toLowerCase().includes(w))).slice(0, 40);
  }, [monsters, q]);
  return (
    <Sheet open wide onClose={onClose} title={ally ? "Add allies" : "Add enemies"}>
      <div data-tour="monster-search" className="flex gap-2">
        <input
          autoFocus
          placeholder={ally ? "Search, like guard or priest" : "Search, like goblin or undead"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${fieldInput} flex-1`}
        />
        <label className="flex items-center gap-1.5 text-[12px] text-muted">
          How many
          <input
            inputMode="numeric"
            value={count}
            onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))}
            className={`${fieldInput} w-12 tabular-nums`}
          />
        </label>
      </div>
      <div data-tour="monster-list" className="mt-2 max-h-[55vh] divide-y divide-line overflow-y-auto border border-line">
        {monsters === null && <p className="px-2.5 py-2 text-[13px] text-muted">Loading monsters...</p>}
        {monsters && matches.length === 0 && <p className="px-2.5 py-2 text-[13px] text-muted">No matches</p>}
        {matches.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onAdd(m, n)}
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-raised"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{m.name}</span>
              <span className="block truncate text-[11px] capitalize text-faint">
                {m.size} {m.type} / {m.hp} hit points / Armor Class {m.ac}
              </span>
            </span>
            <span className="shrink-0 text-[11px] text-muted">Challenge {crText(m.cr)}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex justify-between gap-2">
        <Btn onClick={() => onAdd({ ...blankMonster(), name: q.trim() || (ally ? "Ally" : "Enemy") }, n)}>
          {ally ? "Add a custom ally" : "Add a custom enemy"}
        </Btn>
        <Btn variant="accent" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Sheet>
  );
}
