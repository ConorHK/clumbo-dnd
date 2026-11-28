import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import type { Send } from "./App";
import { Card, Pips } from "./kit";
import { Term } from "./tips";

export function Features({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  return (
    <div className="flex flex-col gap-4">
      {c.resources.length > 0 && (
        <Card title={<Term k="Resources" />}>
          <div className="divide-y divide-line">
            {c.resources.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div>
                  <div className="text-[13px] font-medium">{r.name}</div>
                  <div className="text-[11px] text-faint">Recharges on {r.recharge} rest</div>
                </div>
                <Pips
                  total={r.max}
                  used={s.resUsed[r.id] ?? 0}
                  onUse={() => send({ t: "resource", id: r.id, delta: 1 })}
                  onRestore={() => send({ t: "resource", id: r.id, delta: -1 })}
                />
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card title="Features and traits">
        <div className="divide-y divide-line">
          {c.features.map((f) => (
            <div key={f.name} className="px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-medium">{f.name}</span>
                <span className="shrink-0 text-[11px] text-faint">{f.source}</span>
              </div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Proficiencies">
        <div className="divide-y divide-line">
          {c.proficiencies.map((p) => (
            <div key={p.label} className="flex gap-3 px-3 py-2 text-[13px]">
              <span className="w-20 shrink-0 text-faint">{p.label}</span>
              <span className="text-muted">{p.items.join(", ")}</span>
            </div>
          ))}
        </div>
      </Card>
      {c.backstory && (
        <Card title="Backstory">
          <p className="whitespace-pre-line px-3 py-2.5 text-[13px] leading-relaxed text-muted">{c.backstory}</p>
        </Card>
      )}
    </div>
  );
}
