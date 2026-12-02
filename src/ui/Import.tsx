import { useRef, useState } from "react";
import { joinCampaign, saveCharacter, uid } from "../model/db";
import { scheduleSync } from "../model/sync";
import { authStore } from "../model/auth";
import { ABILITIES, mod, sign } from "../model/rules";
import type { Character } from "../model/types";
import { armorClass } from "../model/items";
import { Btn, Sheet, chipBtn } from "./kit";
import { href } from "./route";

interface Parsed {
  character: Character;
  warnings: string[];
}

const LISTS = ["saveProfs", "skillProfs", "skillExpertise", "otherSpeeds", "slots", "spells", "items", "resources", "features", "attacks", "proficiencies"] as const;

async function readJson(file: File): Promise<Parsed> {
  let c: Character;
  try {
    c = JSON.parse(await file.text());
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const named = !!c && typeof c.name === "string" && typeof c.className === "string" && typeof c.level === "number";
  if (!named || ABILITIES.some((a) => typeof c.abilities?.[a.id] !== "number") || LISTS.some((k) => !Array.isArray(c[k]))) {
    throw new Error("This file is not a character.");
  }
  const { owner, deleted, ...rest } = c;
  return { character: { ...rest, id: uid(), rev: 1 }, warnings: [] };
}

async function upload(file: File): Promise<Parsed> {
  if (/\.json$/i.test(file.name) || file.type === "application/json") return readJson(file);
  const res = await fetch("/api/import/pdf", {
    method: "POST",
    headers: { "content-type": "application/pdf" },
    body: file,
  });
  const body = await res.json().catch(() => ({ error: "Could not reach the server." }));
  if (!res.ok) throw new Error(body.error ?? "Could not read this PDF.");
  return body as Parsed;
}

async function save(c: Character, campaignId?: string) {
  const owner = authStore.get().user?.id;
  await saveCharacter(owner ? { ...c, owner } : c);
  if (campaignId) await joinCampaign(campaignId, c.id);
  scheduleSync();
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-raised px-2 py-1.5">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="text-[14px] font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Preview({ data, onAdd, onCancel, busy }: { data: Parsed; onAdd: () => void; onCancel: () => void; busy: boolean }) {
  const c = data.character;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="text-[15px] font-semibold">{c.name}</div>
        <div className="text-[13px] text-muted">
          {c.race} {c.className} {c.level}
          {c.subclass ? `, ${c.subclass}` : ""}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Hit points" value={c.maxHp} />
        <Stat label="Armor Class" value={armorClass(c, c.items).total} />
        <Stat label="Speed" value={`${c.speed} ft`} />
        <Stat label="Gold" value={c.gold} />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {ABILITIES.map((a) => (
          <Stat key={a.id} label={a.name} value={`${c.abilities[a.id]} (${sign(mod(c.abilities[a.id]))})`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Spells" value={c.spells.length} />
        <Stat label="Items" value={c.items.length} />
        <Stat label="Attacks" value={c.attacks.length} />
      </div>
      {data.warnings.length > 0 && (
        <div className="border border-warn/40 bg-warn/10 px-3 py-2 text-[13px]">
          <div className="mb-1 font-medium text-warn">Check these after you add the character</div>
          <ul className="list-disc pl-4 text-muted">
            {data.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex gap-2">
        <Btn variant="accent" onClick={onAdd} disabled={busy}>
          Add character
        </Btn>
        <Btn variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Btn>
      </div>
    </div>
  );
}

export function ImportButton({ campaignId }: { campaignId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={chipBtn} title="Import a character">
        Import
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Import a character">
        <ImportForm campaignId={campaignId} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

function ImportForm({ campaignId, onDone }: { campaignId?: string; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setParsed(null);
    try {
      setParsed(await upload(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const add = async () => {
    if (!parsed) return;
    setBusy(true);
    try {
      await save(parsed.character, campaignId);
    } finally {
      setBusy(false);
    }
    onDone();
    location.hash = campaignId ? href.campaign(campaignId) : href.sheet(parsed.character.id);
  };

  return (
    <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
        {parsed ? (
          <Preview data={parsed} onAdd={add} onCancel={() => setParsed(null)} busy={busy} />
        ) : (
          <>
            <p className="text-[13px] text-muted">Upload a PDF exported from D&D Beyond, or a character file.</p>
            <div>
              <input
                ref={input}
                type="file"
                accept="application/pdf,.pdf,application/json,.json"
                className="hidden"
                onChange={(e) => pick(e.target.files?.[0])}
              />
              <Btn onClick={() => input.current?.click()} disabled={busy}>
                {busy ? "Reading..." : "Choose file"}
              </Btn>
            </div>
          </>
        )}
        {error && <p className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}
