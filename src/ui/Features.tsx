import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import { GLOSSARY } from "../model/glossary";
import type { Send } from "./App";
import { Card, Pips } from "./kit";
import { Term, useTip } from "./tips";

function sourceText(c: Character, source: string) {
  const level = source.match(/^(.+) (\d+)$/);
  if (level) return `You gained this at ${level[1]} level ${level[2]}.`;
  if (source === "Feat") return GLOSSARY.Feat!;
  if (source === c.race) return `A trait of your species, ${c.race}.`;
  if (source === c.background) return `From your background, ${c.background}.`;
  return `Comes from ${source}.`;
}

function TipButton({ title, text, className, children }: {
  title: string;
  text: string;
  className: string;
  children: string;
}) {
  const tip = useTip();
  return (
    <button
      type="button"
      className={`cursor-help text-left underline decoration-faint decoration-dotted underline-offset-2 ${className}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => tip(e.currentTarget, title, text)}
    >
      {children}
    </button>
  );
}

export function Features({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  return (
    <div className="flex flex-col gap-4">
      {c.resources.length > 0 && (
        <Card title={<Term k="Resources" />}>
          <div className="divide-y divide-line">
            {c.resources.map((r) => {
              const rest = r.recharge === "short" ? "Short Rest" : "Long Rest";
              return (
                <div key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div>
                    {r.text ? (
                      <TipButton title={r.name} text={r.text} className="text-[13px] font-medium">
                        {r.name}
                      </TipButton>
                    ) : (
                      <div className="text-[13px] font-medium">{r.name}</div>
                    )}
                    <div className="text-[11px] text-faint">
                      Recharges on a <Term k={rest}>{rest.toLowerCase()}</Term>
                    </div>
                  </div>
                  <Pips
                    total={r.max}
                    used={s.resUsed[r.id] ?? 0}
                    onUse={() => send({ t: "resource", id: r.id, delta: 1 })}
                    onRestore={() => send({ t: "resource", id: r.id, delta: -1 })}
                  />
                </div>
              );
            })}
          </div>
        </Card>
      )}
      <Card title={<Term k="Features">Features and traits</Term>}>
        <div className="divide-y divide-line">
          {c.features.map((f) => (
            <div key={f.name} className="px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-medium">{f.name}</span>
                <TipButton title={f.source} text={sourceText(c, f.source)} className="shrink-0 text-[11px] text-faint">
                  {f.source}
                </TipButton>
              </div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title={<Term k="Proficiencies" />}>
        <div className="divide-y divide-line">
          {c.proficiencies.map((p) => (
            <div key={p.label} className="flex gap-3 px-3 py-2 text-[13px]">
              <span className="w-20 shrink-0 text-faint">
                <Term k={p.label} />
              </span>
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
