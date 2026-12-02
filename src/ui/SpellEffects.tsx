import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, saveCampaign, uid } from "../model/db";
import { scheduleSync } from "../model/sync";
import type { Campaign, SpellEffect } from "../model/types";
import { Btn, Card, Switch } from "./kit";
import { useToast } from "./toast";
import { effectsOf, playEffect, soundPath } from "./celebrate";

export function SpellEffects({ campaign }: { campaign: Campaign }) {
  const effects = effectsOf(campaign);
  const party = useLiveQuery(() => db.characters.bulkGet(campaign.members), [campaign.members]) ?? [];
  const known = [...new Set(party.flatMap((c) => (c && !c.deleted ? c.spells.map((sp) => sp.name) : [])))].sort();
  const save = (next: SpellEffect[]) => saveCampaign({ ...campaign, effects: next }).then(() => scheduleSync());
  const change = (id: string, patch: Partial<SpellEffect>) => save(effects.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  return (
    <Card
      title={`Spell effects for ${campaign.name}`}
      right={
        <Btn variant="ghost" className="h-7 text-accent" onClick={() => save([...effects, { id: uid(), spells: [], confetti: true }])}>
          New effect
        </Btn>
      }
    >
      <p className="border-b border-line px-3 py-2 text-[12px] text-muted">
        When a player casts one of the chosen spells, their screen bursts with confetti, plays a sound, or both.
      </p>
      <div className="divide-y divide-line">
        {effects.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {effects.map((e) => (
          <EffectRow
            key={e.id}
            campaign={campaign}
            e={e}
            known={known}
            onChange={(patch) => change(e.id, patch)}
            onRemove={async () => {
              if (e.soundAt) await fetch(soundPath(campaign, e), { method: "DELETE" });
              save(effects.filter((x) => x.id !== e.id));
            }}
          />
        ))}
      </div>
    </Card>
  );
}

function EffectRow({
  campaign,
  e,
  known,
  onChange,
  onRemove,
}: {
  campaign: Campaign;
  e: SpellEffect;
  known: string[];
  onChange: (patch: Partial<SpellEffect>) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const res = await fetch(soundPath(campaign, e), { method: "PUT", headers: { "content-type": file.type || "audio/mpeg" }, body: file });
      const body = await res.json().catch(() => ({ error: "Could not reach the server." }));
      if (!res.ok) toast({ text: "Upload failed", detail: body.error });
      else {
        onChange({ soundAt: Date.now() });
        toast({ text: "Sound saved" });
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const removeSound = async () => {
    await fetch(soundPath(campaign, e), { method: "DELETE" });
    onChange({ soundAt: undefined });
  };
  const choices = known.filter((n) => !e.spells.includes(n));
  return (
    <div className="flex flex-col gap-2 px-3 py-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-muted">When casting</span>
        {e.spells.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChange({ spells: e.spells.filter((x) => x !== s) })}
            title={`Remove ${s}`}
            className="border border-line bg-raised px-1.5 py-0.5 text-[12px] font-medium"
          >
            {s} x
          </button>
        ))}
        <select
          value=""
          onChange={(ev) => ev.target.value && onChange({ spells: [...e.spells, ev.target.value] })}
          className="h-7 border border-line bg-bg px-1 text-[12px] outline-none"
        >
          <option value="">Add a spell</option>
          {choices.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex cursor-pointer items-center gap-2 text-[13px]">
          <Switch on={e.confetti} label="Confetti" onChange={(on) => onChange({ confetti: on })} />
          Confetti
        </label>
        <input ref={input} type="file" accept="audio/*" className="hidden" onChange={(ev) => upload(ev.target.files?.[0])} />
        <Btn className="h-7" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading..." : e.soundAt ? "Replace sound" : "Add a sound"}
        </Btn>
        {e.soundAt && (
          <Btn variant="ghost" className="h-7" onClick={removeSound}>
            Remove sound
          </Btn>
        )}
        <Btn className="h-7" onClick={() => playEffect(campaign, e)}>
          Try it
        </Btn>
        <Btn variant="ghost" className="ml-auto h-7 text-danger" onClick={onRemove}>
          Delete
        </Btn>
      </div>
    </div>
  );
}
