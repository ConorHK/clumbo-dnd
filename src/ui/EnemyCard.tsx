import type { ReactNode } from "react";
import type { EnemyView, Status, Weaknesses } from "../model/encounter";
import { Badge } from "./kit";

const TONES: Record<Status, "ok" | "warn" | "danger" | "muted"> = {
  Healthy: "ok",
  Bloodied: "warn",
  "Near death": "danger",
  Defeated: "muted",
};

export const StatusBadge = ({ status }: { status: Status }) => <Badge tone={TONES[status]}>{status}</Badge>;

const list = (xs: string[]) => xs.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(", ");

function WeakLines({ w }: { w: Weaknesses }) {
  const rows = [
    ["Takes extra damage from", w.vulnerable],
    ["Takes half damage from", w.resist],
    ["Takes no damage from", w.immune],
    ["Can't be", w.conditionImmune],
  ] as const;
  const shown = rows.filter(([, xs]) => xs.length);
  if (!shown.length) return <p className="text-[12px] text-muted">No weaknesses or resistances.</p>;
  return (
    <div className="flex flex-col gap-0.5">
      {shown.map(([label, xs]) => (
        <p key={label} className="text-[12px]">
          <span className="text-muted">{label}: </span>
          {list([...xs])}
        </p>
      ))}
    </div>
  );
}

// One enemy as players see it; children hold buttons such as loot or Hunter's Lore.
export function EnemyCard({ e, children }: { e: EnemyView; children?: ReactNode }) {
  return (
    <div className={`flex flex-col gap-1.5 px-3 py-2.5 ${e.defeated ? "opacity-70" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{e.name}</span>
        {e.status && <StatusBadge status={e.status} />}
      </div>
      {e.type && <p className="text-[12px] capitalize text-muted">{e.type}</p>}
      {e.description && <p className="text-[12px] text-muted">{e.description}</p>}
      {e.conditions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {e.conditions.map((x) => (
            <Badge key={x} tone="warn">
              {x}
            </Badge>
          ))}
        </div>
      )}
      {e.weaknesses && (
        <div className="border-l-2 border-accent/50 pl-2">
          {e.revealedBy && <p className="text-[11px] text-accent">Known from {e.revealedBy}</p>}
          <WeakLines w={e.weaknesses} />
        </div>
      )}
      {children}
    </div>
  );
}
