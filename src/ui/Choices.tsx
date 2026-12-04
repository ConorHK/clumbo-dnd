import { useState } from "react";
import type { Character, Feature } from "../model/types";
import { useMonsters } from "../model/content";
import { choicesOf, normalize, picksOf, reminders, withPicks, type ChoiceCtx, type Choices, type SwapRule } from "../model/choices";
import { bumpCharacter } from "../model/db";
import { scheduleSync } from "../model/sync";
import { useCampaignPacks } from "./packs";
import { useToast } from "./toast";
import { Btn } from "./kit";

export function useChoiceCtx(c: Character): ChoiceCtx {
  const packs = useCampaignPacks(c.id) ?? [];
  const monsters = useMonsters(
    [],
    c.features.some((f) => /^wild shape$/i.test(f.name)),
  );
  return { c, packs, monsters };
}

export function useFeatures(c: Character) {
  const ctx = useChoiceCtx(c);
  const toast = useToast();
  const features = c.features.map((f) => normalize(f, ctx));
  const choices = features.map((f) => choicesOf(f, ctx));
  const set = async (i: number, picks: string[]) => {
    const ch = choices[i];
    if (!ch) return;
    const next = features.map((x, j) => (j === i ? withPicks(x, ch, picks) : x));
    await bumpCharacter(c, { features: next });
    scheduleSync();
    toast({ text: `${features[i]!.name}: ${picks.join(", ") || "none"}` });
  };
  return { ctx, features, choices, set };
}

const HINT: Record<SwapRule, string> = {
  short: "Swap this after a short or long rest.",
  long: "Swap this after a long rest.",
  level: "Swap this when you gain a level.",
};

export const hintOf = (ch: Choices) => (ch.rule ? HINT[ch.rule] : "This choice is permanent.");

export function ChoiceView({
  ch,
  picks,
  editable,
  swap,
  onSet,
}: {
  ch: Choices;
  picks: string[];
  editable: boolean;
  swap?: boolean;
  onSet: (picks: string[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  const done = picks.length >= ch.count;
  const open = editable && (swap || editing || !done);
  const full = picks.length >= ch.count;
  const toggle = (name: string) => {
    if (!ch.multi) return picks[0] !== name && onSet([name]);
    if (picks.includes(name)) onSet(picks.filter((x) => x !== name));
    else if (!full) onSet([...picks, name]);
  };
  const chosen = ch.options.filter((o) => picks.includes(o.name));

  return (
    <div className="flex flex-col gap-1.5">
      {!done && editable && (
        <p className="text-[12px] font-medium text-warn">{ch.multi ? `Choose ${ch.count - picks.length} more.` : "Choose one option."}</p>
      )}
      {ch.multi && done && open && <p className="text-[12px] text-muted">Tap one to remove it, then pick another.</p>}
      {!open ? (
        ch.multi ? (
          <div className="flex flex-wrap gap-1.5">
            {chosen.map((o) => (
              <span key={o.name} className="border border-accent bg-accent/8 px-2 py-1 text-[12px]">
                <span className="font-medium">{o.name}</span> <span className="text-muted">{o.text}</span>
              </span>
            ))}
          </div>
        ) : (
          chosen.map((o) => <OptionCard key={o.name} name={o.name} text={o.text} on />)
        )
      ) : ch.multi ? (
        <div className="flex flex-wrap gap-1.5">
          {ch.options.map((o) => {
            const on = picks.includes(o.name);
            return (
              <button
                key={o.name}
                type="button"
                title={o.text}
                disabled={!on && full}
                onClick={() => toggle(o.name)}
                className={`border px-2 py-1 text-[12px] ${on ? "border-accent bg-accent/10 font-medium text-accent" : "border-line"} ${
                  !on && full ? "opacity-40" : "hover:border-faint"
                }`}
              >
                {o.name}
              </button>
            );
          })}
        </div>
      ) : (
        ch.options.map((o) => (
          <OptionCard key={o.name} name={o.name} text={swap ? undefined : o.text} on={picks[0] === o.name} onPick={() => toggle(o.name)} />
        ))
      )}
      {!swap && done && (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-[12px] text-faint">{hintOf(ch)}</p>
          {editable && (
            <Btn variant="ghost" className="h-7 text-accent" onClick={() => setEditing(!editing)}>
              {editing ? "Done" : "Change"}
            </Btn>
          )}
        </div>
      )}
    </div>
  );
}

function OptionCard({ name, text, on, onPick }: { name: string; text?: string; on: boolean; onPick?: () => void }) {
  return (
    <button
      type="button"
      disabled={!onPick}
      onClick={onPick}
      className={`flex items-start gap-2 border p-2 text-left ${on ? "border-accent bg-accent/8" : "border-line"} ${onPick && !on ? "hover:border-faint" : ""}`}
    >
      <span className={`mt-1 size-3 shrink-0 rounded-full border ${on ? "border-accent bg-accent" : "border-faint"}`} />
      <span>
        <span className="block text-[13px] font-medium">{name}</span>
        {text && <span className="block text-[12px] text-muted">{text}</span>}
      </span>
    </button>
  );
}

function Reminders({ items }: { items: { feature: string; text: string }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {items.map((r) => (
        <li key={`${r.feature}-${r.text}`} className="text-[12px] text-muted">
          <span className="font-medium text-fg">{r.feature}:</span> {r.text}
        </li>
      ))}
    </ul>
  );
}

export function RestSwaps({ c, rest }: { c: Character; rest: "short" | "long" }) {
  const { ctx, features, choices, set } = useFeatures(c);
  const swappable = features
    .map((f, i) => ({ f, i, ch: choices[i] }))
    .filter((x): x is { f: Feature; i: number; ch: Choices } => !!x.ch?.rule && (x.ch.rule === "short" || (rest === "long" && x.ch.rule === "long")));
  const notes = reminders(c, rest, ctx);
  if (swappable.length === 0 && notes.length === 0) return null;
  return (
    <section className="mb-4 flex flex-col gap-3">
      <h4 className="text-[13px] font-semibold">You can also swap</h4>
      {swappable.map(({ f, i, ch }) => (
        <div key={f.name} className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium">{f.name}</span>
          <ChoiceView ch={ch} picks={picksOf(f, ch, c)} editable swap onSet={(p) => set(i, p)} />
        </div>
      ))}
      <Reminders items={notes} />
    </section>
  );
}

export function LevelSwaps({
  model,
  swaps,
  onSwap,
}: {
  model: ReturnType<typeof useFeatures>;
  swaps: Record<string, string[]>;
  onSwap: (name: string, picks: string[]) => void;
}) {
  const { ctx, features, choices } = model;
  const c = ctx.c;
  const swappable = features.map((f, i) => ({ f, ch: choices[i] })).filter((x): x is { f: Feature; ch: Choices } => x.ch?.rule === "level");
  const notes = reminders(c, "level", ctx);
  if (swappable.length === 0 && notes.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="-mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">You can also swap</div>
      {swappable.map(({ f, ch }) => (
        <div key={f.name} className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium">{f.name}</span>
          <ChoiceView ch={ch} picks={swaps[f.name] ?? picksOf(f, ch, c)} editable swap onSet={(p) => onSwap(f.name, p)} />
        </div>
      ))}
      <Reminders items={notes} />
    </div>
  );
}
