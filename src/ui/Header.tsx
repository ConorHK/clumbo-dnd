import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { syncStore } from "../model/sync";
import { SettingsButton } from "./Display";
import { useAppRolls } from "./dicePref";
import type { Character } from "../model/types";
import type { SheetState } from "../model/reduce";
import { abilityMod, initiative, profBonus, roll, sign, spellAttack, spellDc } from "../model/rules";
import type { Send } from "./App";
import { Btn, Sheet } from "./kit";
import { Die } from "./dice";
import { Term, useTip } from "./tips";
import { useToast } from "./toast";
import { ModeTags, allEffects, useD20, useMods } from "./roller";
import { speedOf } from "../model/effects";
import { LevelUpButton } from "./LevelUp";
import { EditButton } from "./EditCharacter";
import { armorClass } from "../model/items";
import { CharacterFace } from "./Avatar";
import { SpellDetails } from "./Spells";
import { RestSwaps } from "./Choices";

export function Header({ c, s, send, editable, search }: { c: Character; s: SheetState; send: Send; editable: boolean; search?: ReactNode }) {
  const d20 = useD20();
  const initMods = useMods("initiative", "dex");
  const [rest, setRest] = useState<"short" | "long" | null>(null);
  const [concOpen, setConcOpen] = useState(false);
  const conc = s.spells.find((x) => x.id === s.concentration);
  const dc = spellDc(c);
  const atk = spellAttack(c);
  const speed = speedOf(c.speed, allEffects(s), s.exhaustion);
  const ac = armorClass(c, s.items);

  const rollInit = () => d20("Initiative", initiative(c), "initiative", "dex");

  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <Portrait c={c} s={s} send={send} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold tracking-tight">{c.name}</h1>
          <p className="text-[13px] text-muted">
            {c.race} {c.className} {c.level}
            {c.subclass && <span className="text-faint"> / {c.subclass}</span>}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {editable && <EditButton c={c} />}
            {editable && <LevelUpButton c={c} />}
            <SettingsButton chip />
          </div>
          <SyncDot />
        </div>
        <div data-tour="rest" className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <Btn find="stat:shortRest" onClick={() => setRest("short")}>
            Short rest
          </Btn>
          <Btn find="stat:longRest" onClick={() => setRest("long")}>
            Long rest
          </Btn>
        </div>
      </div>

      {search}

      <div data-tour="stats" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <Stat label="Armor Class" value={ac.total} hint={ac.parts.join(" + ")} detail={`${ac.parts.join(" + ")} = ${ac.total}`} />
        <Stat label="Initiative" value={sign(initiative(c) + initMods.flat)} onClick={rollInit} tags={<ModeTags kind="initiative" ability="dex" />} />
        <Stat
          label="Speed"
          value={`${speed} ft`}
          hint={speed === c.speed ? c.otherSpeeds.join(", ") : `Normally ${c.speed} ft`}
          warn={speed !== c.speed}
        />
        <Stat label="Proficiency Bonus" value={sign(profBonus(c.level))} />
        {dc !== null && <Stat label="Spell Save DC" value={dc} />}
        {atk !== null && <Stat label="Spell Attack Bonus" value={sign(atk)} />}
      </div>

      {conc && (
        <div className="border border-warn/30 bg-warn/10 px-3 py-2 text-[13px]">
          <div className="flex items-center justify-between">
            <span>
              <Term k="Concentration">Concentrating</Term> on{" "}
              <button
                type="button"
                aria-expanded={concOpen}
                onClick={() => setConcOpen(!concOpen)}
                className="font-semibold underline decoration-faint decoration-dotted underline-offset-2 hover:text-accent"
              >
                {conc.name}
              </button>
            </span>
            <Btn variant="ghost" className="h-7" onClick={() => send({ t: "drop" })}>
              Drop
            </Btn>
          </div>
          {concOpen && <SpellDetails sp={conc} />}
        </div>
      )}

      <ShortRest c={c} s={s} open={rest === "short"} onClose={() => setRest(null)} send={send} />
      <Sheet open={rest === "long"} onClose={() => setRest(null)} title="Long rest">
        <p className="mb-4 text-[13px] text-muted">
          Restores HP, spell slots and resources, and regains {Math.max(1, Math.floor(c.level / 2))} hit dice.
        </p>
        <RestSwaps c={c} rest="long" />
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setRest(null)}>
            Cancel
          </Btn>
          <Btn
            variant="accent"
            onClick={() => {
              send({ t: "longRest" });
              setRest(null);
            }}
          >
            Take long rest
          </Btn>
        </div>
      </Sheet>
    </header>
  );
}

async function toPortrait(file: File) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/webp", 0.85);
}

function Portrait({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  return (
    <>
      <button
        type="button"
        title="Change portrait"
        onClick={() => input.current?.click()}
        className="group relative flex size-[78px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-raised"
      >
        <CharacterFace c={c} s={s} />
        <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-[9px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
          Change
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            send({ t: "portrait", data: await toPortrait(file) });
          } catch {
            toast({ text: "Image unreadable. Try another file." });
          }
        }}
      />
    </>
  );
}

const syncLook = {
  syncing: { dot: "bg-warn animate-pulse", label: "Syncing" },
  offline: { dot: "bg-danger", label: "Offline, saved on device" },
  signedOut: { dot: "bg-danger", label: "Signed out, saved on device" },
};

const SLOW_SYNC_MS = 1500;

function SyncDot() {
  const status = useSyncExternalStore(syncStore.subscribe, syncStore.get);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (status !== "syncing") return;
    const t = setTimeout(() => setSlow(true), SLOW_SYNC_MS);
    return () => clearTimeout(t);
  }, [status]);
  if (status === "synced" || (status === "syncing" && !slow)) return null;
  const look = syncLook[status];
  return (
    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-faint">
      <span className={`size-1.5 rounded-full ${look.dot}`} />
      {look.label}
    </div>
  );
}

const FIND: Record<string, string> = {
  "Armor Class": "stat:ac",
  Initiative: "stat:initiative",
  Speed: "stat:speed",
  "Proficiency Bonus": "stat:proficiency",
  "Spell Save DC": "stat:spellDc",
  "Spell Attack Bonus": "stat:spellAttack",
};

function Stat({
  label,
  value,
  hint,
  detail,
  onClick,
  tags,
  warn,
}: {
  label: string;
  value: string | number;
  hint?: string;
  detail?: string;
  onClick?: () => void;
  tags?: ReactNode;
  warn?: boolean;
}) {
  const tip = useTip();
  const body = (
    <>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
        <Term k={label} />
      </div>
      <div className={`flex items-center gap-1.5 text-lg font-semibold tabular-nums ${warn ? "text-danger" : ""}`}>
        {value}
        {onClick && <Die className="text-accent" />}
        {tags}
      </div>
      {hint && <div className="truncate text-[10px] text-faint">{hint}</div>}
    </>
  );
  const cls = "flex flex-col justify-start border border-line bg-panel px-3 py-2 text-left";
  if (detail) {
    return (
      <button
        type="button"
        data-find={FIND[label]}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => tip(e.currentTarget, label, detail)}
        className={`${cls} hover:border-faint`}
      >
        {body}
      </button>
    );
  }
  return onClick ? (
    <button type="button" data-find={FIND[label]} onClick={onClick} className={`${cls} hover:border-faint`}>
      {body}
    </button>
  ) : (
    <div data-find={FIND[label]} className={cls}>
      {body}
    </div>
  );
}

function ShortRest({ c, s, open, onClose, send }: { c: Character; s: SheetState; open: boolean; onClose: () => void; send: Send }) {
  const left = c.level - s.hitDiceUsed;
  const appRolls = useAppRolls();
  const [dice, setDice] = useState(0);
  const [healed, setHealed] = useState("");
  const con = abilityMod(c, "con");

  const doRoll = () => {
    let total = 0;
    for (let i = 0; i < dice; i++) total += Math.max(1, roll(`1d${c.hitDie}`).total + con);
    setHealed(String(total));
  };

  const close = () => {
    setDice(0);
    setHealed("");
    onClose();
  };

  const finish = () => {
    send({ t: "shortRest", spent: dice, healed: Number(healed) || 0 });
    close();
  };

  return (
    <Sheet open={open} onClose={close} title="Short rest">
      <p className="mb-2 text-[13px] text-muted">
        One hour of downtime. Spend <Term k="Hit Dice">hit dice</Term> to heal. Some abilities refill.
      </p>
      <p className="mb-3 text-[13px] text-muted">
        Hit dice left: {left} of {c.level} (d{c.hitDie} {sign(con)} each)
      </p>
      <div className="mb-3 flex items-center gap-2">
        <Btn onClick={() => setDice(Math.max(0, dice - 1))}>-</Btn>
        <span className="w-16 text-center tabular-nums">{dice} dice</span>
        <Btn onClick={() => setDice(Math.min(left, dice + 1))}>+</Btn>
        {appRolls && (
          <Btn variant="ghost" disabled={dice === 0} onClick={doRoll}>
            Roll
          </Btn>
        )}
      </div>
      {!appRolls && dice > 0 && (
        <p className="mb-2 text-[13px]">
          Roll {dice}d{c.hitDie}
          {con !== 0 && `, then ${con > 0 ? "add" : "subtract"} ${Math.abs(con * dice)}`}. Enter the total below.
        </p>
      )}
      <input
        inputMode="numeric"
        placeholder="HP regained"
        value={healed}
        onChange={(e) => setHealed(e.target.value.replace(/\D/g, ""))}
        className="mb-4 h-10 w-full border border-line bg-bg px-3 outline-none focus:border-accent"
      />
      <RestSwaps c={c} rest="short" />
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" onClick={close}>
          Cancel
        </Btn>
        <Btn variant="accent" onClick={finish}>
          Take short rest
        </Btn>
      </div>
    </Sheet>
  );
}
