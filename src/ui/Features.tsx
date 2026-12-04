import { useState } from "react";
import type { Character, Feature } from "../model/types";
import { featureOptions, swapRule, withOptions, type SwapRule } from "../model/options";
import { useCampaignPacks } from "./packs";
import type { SheetState } from "../model/reduce";
import { GLOSSARY } from "../model/glossary";
import type { Send } from "./App";
import { Btn, Card, Pips } from "./kit";
import { Term, useTip } from "./tips";
import { useToast } from "./toast";
import { bumpCharacter } from "../model/db";
import { scheduleSync } from "../model/sync";
import { resourcesOf } from "../model/resources";

function sourceText(c: Character, source: string) {
  const level = source.match(/^(.+) (\d+)$/);
  if (level) return `Gained at ${level[1]} level ${level[2]}.`;
  if (source === "Feat") return GLOSSARY.Feat!;
  if (source === c.race) return `${c.race} species trait.`;
  if (source === c.background) return `${c.background} background.`;
  return `Source: ${source}.`;
}

function TipButton({ title, text, className, children }: { title: string; text: string; className: string; children: string }) {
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

function useFeatures(c: Character) {
  const packs = useCampaignPacks(c.id) ?? [];
  const toast = useToast();
  const features = c.features.map((f) => withOptions(f, packs));
  const choose = async (i: number, choice: string) => {
    const f = features[i]!;
    await bumpCharacter(c, { features: features.map((x, j) => (j === i ? { ...x, choice } : x)) });
    scheduleSync();
    toast({ text: `${f.name}: ${choice}` });
  };
  return { features, choose };
}

export function RestSwaps({ c, rest }: { c: Character; rest: SwapRule }) {
  const { features, choose } = useFeatures(c);
  const swappable = features
    .map((f, i) => ({ f, i, rule: swapRule(f.text) }))
    .filter((x) => x.rule && (rest === "long" || x.rule === "short") && featureOptions(x.f.text).options.length);
  if (swappable.length === 0) return null;
  return (
    <section className="mb-4 flex flex-col gap-2">
      <h4 className="text-[13px] font-semibold">Swap your choices</h4>
      {swappable.map(({ f, i }) => (
        <div key={f.name} className="flex flex-col gap-1.5">
          <span className="text-[12px] text-muted">{f.name}</span>
          <OptionList feature={f} editable short onChoose={(choice) => choose(i, choice)} />
        </div>
      ))}
    </section>
  );
}

const SWAP_HINT: Record<SwapRule, string> = {
  short: "Swap this after a short or long rest.",
  long: "Swap this after a long rest.",
};

export function Features({ c, s, send, editable }: { c: Character; s: SheetState; send: Send; editable: boolean }) {
  const { features, choose } = useFeatures(c);
  const resources = resourcesOf(c);
  return (
    <div className="flex flex-col gap-4">
      {resources.length > 0 && (
        <Card title={<Term k="Resources" />}>
          <div className="divide-y divide-line">
            {resources.map((r) => {
              const rest = r.recharge === "short" ? "Short Rest" : "Long Rest";
              return (
                <div key={r.id} data-find={`resource:${r.id}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div>
                    {r.text ? (
                      <TipButton title={r.name} text={r.text} className="text-[13px] font-medium">
                        {r.name}
                      </TipButton>
                    ) : (
                      <div className="text-[13px] font-medium">{r.name}</div>
                    )}
                    <div className="text-[11px] text-faint">
                      Refills on a <Term k={rest}>{rest.toLowerCase()}</Term>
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
          {features.map((f, i) => (
            <div key={`${f.name}-${i}`} data-find={`feature:${f.name}`} className="px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-medium">{f.name}</span>
                <TipButton title={f.source} text={sourceText(c, f.source)} className="shrink-0 text-[11px] text-faint">
                  {f.source}
                </TipButton>
              </div>
              <FeatureBody feature={f} editable={editable} onChoose={(choice) => choose(i, choice)} />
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
      <EditableText
        title="Notes"
        value={s.text.notes}
        empty="Track quests, names and loot here."
        onSave={(value) => send({ t: "text", field: "notes", value })}
      />
      <EditableText
        title="Backstory"
        value={s.text.backstory}
        empty="Write where your character comes from and what they want."
        onSave={(value) => send({ t: "text", field: "backstory", value })}
      />
    </div>
  );
}

function EditableText({ title, value, empty, onSave }: { title: string; value: string; empty: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  return (
    <Card
      title={title}
      right={
        editing ? (
          <div className="flex gap-1">
            <Btn variant="ghost" className="h-7" onClick={() => setDraft(null)}>
              Cancel
            </Btn>
            <Btn
              variant="accent"
              className="h-7"
              onClick={() => {
                if (draft !== value) onSave(draft);
                setDraft(null);
              }}
            >
              Save
            </Btn>
          </div>
        ) : (
          <Btn variant="ghost" className="h-7" onClick={() => setDraft(value)}>
            Edit
          </Btn>
        )
      }
    >
      {editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={Math.min(20, Math.max(6, draft.split("\n").length + 2))}
          className="block w-full resize-y bg-transparent px-3 py-2.5 text-[13px] leading-relaxed outline-none"
        />
      ) : value ? (
        <p className="whitespace-pre-line px-3 py-2.5 text-[13px] leading-relaxed text-muted">{value}</p>
      ) : (
        <button type="button" onClick={() => setDraft("")} className="block w-full px-3 py-2.5 text-left text-[13px] text-faint">
          {empty}
        </button>
      )}
    </Card>
  );
}

function FeatureBody({ feature, editable, onChoose }: { feature: Feature; editable: boolean; onChoose: (choice: string) => void }) {
  const { intro, options, after } = featureOptions(feature.text);
  if (!options.length) return <p className="mt-0.5 whitespace-pre-line text-[13px] leading-relaxed text-muted">{feature.text}</p>;
  const rule = swapRule(feature.text);
  return (
    <div className="mt-1 flex flex-col gap-1.5">
      <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">{intro}</p>
      {!feature.choice && <p className="text-[12px] font-medium text-warn">Choose one option.</p>}
      <OptionList feature={feature} editable={editable} onChoose={onChoose} />
      {rule && feature.choice && <p className="text-[12px] text-faint">{SWAP_HINT[rule]}</p>}
      {after && <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">{after}</p>}
    </div>
  );
}

function OptionList({
  feature,
  editable,
  short,
  onChoose,
}: {
  feature: Feature;
  editable: boolean;
  short?: boolean;
  onChoose: (choice: string) => void;
}) {
  return (
    <>
      {featureOptions(feature.text).options.map((o) => {
        const on = feature.choice === o.name;
        return (
          <button
            key={o.name}
            type="button"
            disabled={!editable}
            onClick={() => !on && onChoose(o.name)}
            className={`flex items-start gap-2 border p-2 text-left ${on ? "border-accent bg-accent/8" : "border-line"} ${
              editable && !on ? "hover:border-faint" : ""
            }`}
          >
            <span className={`mt-1 size-3 shrink-0 rounded-full border ${on ? "border-accent bg-accent" : "border-faint"}`} />
            <span>
              <span className="block text-[13px] font-medium">{o.name}</span>
              {!short && <span className="block text-[12px] text-muted">{o.text}</span>}
            </span>
          </button>
        );
      })}
    </>
  );
}
