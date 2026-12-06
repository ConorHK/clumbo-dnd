import { useState } from "react";
import type { Character, Spell } from "../model/types";
import type { SheetState } from "../model/reduce";
import { abilityName, mainDie, sign, spellAttack, spellDamage, spellDc } from "../model/rules";
import { resourcesOf } from "../model/resources";
import { spellsFor } from "../model/content";
import { useCampaignPacks } from "./packs";
import type { Send } from "./App";
import { Badge, Btn, Card, Pips, Sheet } from "./kit";
import { Term } from "./tips";
import { Die } from "./dice";
import { useD20, useDamage, useMods } from "./roller";

const levelName = (l: number) => (l === 0 ? "Cantrips" : `Level ${l}`);

const DAILY_PREP = ["cleric", "druid", "paladin", "wizard"];

const preparesDaily = (c: Character) => DAILY_PREP.includes(c.className.toLowerCase());

const SPELL_SWAPS: Record<string, string> = {
  cleric: "After a long rest, change any prepared spells. Swap one cantrip when you gain a level.",
  druid: "After a long rest, change any prepared spells. Swap one cantrip when you gain a level.",
  wizard: "After a long rest, change any prepared spells and swap one cantrip.",
  paladin: "After a long rest, swap one spell.",
  ranger: "After a long rest, swap one spell.",
  bard: "When you gain a level, swap one spell and one cantrip.",
  sorcerer: "When you gain a level, swap one spell and one cantrip.",
  warlock: "When you gain a level, swap one spell and one cantrip.",
};

export const isReady = (sp: Spell, s: SheetState, c: Character) =>
  !preparesDaily(c) || sp.level === 0 || !!sp.alwaysPrepared || s.prepared.includes(sp.id);

const preparedCount = (s: SheetState, c: Character) => s.spells.filter((sp) => sp.level > 0 && !sp.alwaysPrepared && isReady(sp, s, c)).length;

function usePreparedMax(c: Character) {
  const packs = useCampaignPacks(c.id) ?? [];
  if (c.preparedMax !== undefined) return c.preparedMax;
  const cls = packs.flatMap((p) => p.classes ?? []).find((x) => x.name.toLowerCase() === c.className.toLowerCase());
  return cls?.levels.find((l) => l.level === c.level)?.prepared;
}

export function Spells({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const [managing, setManaging] = useState(false);
  const [adding, setAdding] = useState(false);
  const shown = managing ? s.spells : s.spells.filter((sp) => isReady(sp, s, c));
  const slotLevels = c.slots.flatMap((n, i) => (n > 0 ? [i + 1] : []));
  const levels = [...new Set([...shown.map((x) => x.level), ...slotLevels])].sort((a, b) => a - b);
  const count = preparedCount(s, c);
  const daily = preparesDaily(c);
  const max = usePreparedMax(c);
  const full = max !== undefined && count >= max;

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={<Term k="Prepared Spells" />}
        right={
          <div className="flex gap-1">
            <Btn variant="ghost" className="h-7" onClick={() => setAdding(true)}>
              Add spells
            </Btn>
            <Btn variant={managing ? "accent" : "ghost"} className="h-7" onClick={() => setManaging(!managing)}>
              {managing ? "Done" : "Change"}
            </Btn>
          </div>
        }
      >
        <div className="flex items-baseline gap-2 px-3 py-2.5">
          <span className="text-xl font-semibold tabular-nums">{count}</span>
          {max !== undefined && <span className={`text-[13px] ${count > max ? "text-danger" : "text-muted"}`}>of {max} prepared</span>}
          {managing && (
            <span className="ml-auto text-[11px] text-faint">
              {daily ? "Tick the spells you want ready today." : "Remove a spell to make room for a new one."}
            </span>
          )}
        </div>
        {managing && SPELL_SWAPS[c.className.toLowerCase()] && (
          <p className="border-t border-line px-3 py-2 text-[12px] text-muted">{SPELL_SWAPS[c.className.toLowerCase()]}</p>
        )}
      </Card>
      {levels.map((l) => {
        const total = c.slots[l - 1] ?? 0;
        const used = s.slotsUsed[l - 1] ?? 0;
        const rows = shown.filter((x) => x.level === l);
        return (
          <Card
            key={l}
            title={<Term k={l === 0 ? "Cantrips" : "Spell Slots"}>{levelName(l)}</Term>}
            right={
              l > 0 && total > 0 ? (
                <Pips
                  total={total}
                  used={used}
                  onUse={() => send({ t: "slot", level: l, delta: 1 })}
                  onRestore={() => send({ t: "slot", level: l, delta: -1 })}
                />
              ) : undefined
            }
          >
            <div className="divide-y divide-line">
              {rows.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
              {rows.map((sp) =>
                managing ? (
                  <ManageRow key={sp.id} sp={sp} on={isReady(sp, s, c)} full={full} daily={daily} send={send} />
                ) : (
                  <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
                ),
              )}
            </div>
          </Card>
        );
      })}
      {adding && <SpellPicker c={c} s={s} send={send} full={full} max={max} onClose={() => setAdding(false)} />}
    </div>
  );
}

function ManageRow({ sp, on, full, daily, send }: { sp: Spell; on: boolean; full: boolean; daily: boolean; send: Send }) {
  const locked = !!sp.alwaysPrepared;
  const plain = sp.level === 0 || !daily;
  const blocked = !on && full;
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      {plain ? (
        <span className="flex-1 text-[13px] font-medium">{sp.name}</span>
      ) : (
        <button
          type="button"
          disabled={locked || blocked}
          onClick={() => send({ t: "prepare", spellId: sp.id, on: !on })}
          className="flex flex-1 items-center gap-3 text-left"
        >
          <span className={`size-4 shrink-0 border ${on ? "border-accent bg-accent" : "border-faint"} ${locked ? "opacity-60" : ""}`} />
          <span className={`flex-1 text-[13px] font-medium ${blocked ? "text-faint" : ""}`}>{sp.name}</span>
          {blocked && <span className="text-[11px] text-faint">Limit reached</span>}
        </button>
      )}
      {locked ? (
        <Badge>Always</Badge>
      ) : (
        <Btn
          variant="ghost"
          className="h-7 w-7 px-0 text-faint"
          title={`Remove ${sp.name}`}
          onClick={() => send({ t: "forget", spellId: sp.id, name: sp.name })}
        >
          x
        </Btn>
      )}
    </div>
  );
}

export function SpellDetails({ sp }: { sp: Spell }) {
  return (
    <div className="mt-2 whitespace-pre-line bg-raised p-2.5 text-[13px] leading-relaxed text-muted">
      <div className="mb-1 text-[11px] text-faint">
        {sp.school} / {sp.castingTime} / {sp.range} / {sp.components} / {sp.duration}
      </div>
      {sp.description}
      {sp.higherLevel && (
        <>
          {"\n\n"}
          <span className="font-medium text-fg">At higher levels. </span>
          {sp.higherLevel}
        </>
      )}
    </div>
  );
}

function SpellPicker({
  c,
  s,
  send,
  full,
  max,
  onClose,
}: {
  c: Character;
  s: SheetState;
  send: Send;
  full: boolean;
  max?: number;
  onClose: () => void;
}) {
  const packs = useCampaignPacks(c.id);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<number | "all">("all");
  const [allClasses, setAllClasses] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const maxLevel = allClasses ? Math.max(1, c.slots.length) : c.slots.length;
  const known = new Set(s.spells.map((x) => x.id));
  const q = query.trim().toLowerCase();
  const list = packs
    ? spellsFor(packs, allClasses ? null : c.className, maxLevel).filter(
        (sp) => (level === "all" || sp.level === level) && (!q || sp.name.toLowerCase().includes(q)),
      )
    : [];

  const daily = preparesDaily(c);
  const learn = (sp: Spell) => {
    send({ t: "learn", spell: sp });
    if (daily && sp.level > 0 && !full) send({ t: "prepare", spellId: sp.id, on: true });
  };
  const blocked = (sp: Spell) => !daily && full && sp.level > 0;

  return (
    <Sheet open onClose={onClose} title={allClasses ? "Add spells from any class" : `Add ${c.className} spells`}>
      <div className="flex flex-col gap-2">
        <input
          placeholder="Search spells"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 border border-line bg-bg px-2 outline-none focus:border-accent"
        />
        <div className="flex flex-wrap gap-1">
          {(["all", ...Array.from({ length: maxLevel + 1 }, (_, i) => i)] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLevel(l)}
              className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${level === l ? "bg-accent text-on-accent" : "bg-raised text-muted"}`}
            >
              {l === "all" ? "All" : l === 0 ? "Cantrips" : `Level ${l}`}
            </button>
          ))}
        </div>
        {!daily && full && <p className="text-[11px] text-faint">You have {max} spells, your limit. Remove one under Change to add another.</p>}
        <label className="flex items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" checked={allClasses} onChange={(e) => setAllClasses(e.target.checked)} />
          Show spells from every class, for feats like Magic Initiate
        </label>
      </div>
      <div className="mt-2 max-h-[50vh] divide-y divide-line overflow-y-auto border border-line">
        {!packs && <p className="px-3 py-2.5 text-[13px] text-muted">Loading spells...</p>}
        {packs && list.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">No spells match.</p>}
        {list.map((sp) => (
          <div key={sp.id} className="px-3 py-2">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setOpen(open === sp.id ? null : sp.id)} className="min-w-0 flex-1 text-left">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-medium">{sp.name}</span>
                  {sp.concentration && <Badge tone="warn">Concentration</Badge>}
                  {sp.ritual && <Badge>Ritual</Badge>}
                </div>
                <div className="truncate text-[11px] text-faint">
                  {levelName(sp.level)} / {sp.school} / {sp.castingTime}
                </div>
              </button>
              <Btn className="h-7" disabled={known.has(sp.id) || blocked(sp)} onClick={() => learn(sp)}>
                {known.has(sp.id) ? "Added" : blocked(sp) ? "Full" : "Add"}
              </Btn>
            </div>
            {open === sp.id && <SpellDetails sp={sp} />}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-snug text-faint">{packs?.map((p) => p.attribution).join(" ")}</p>
      <div className="mt-3 flex justify-end">
        <Btn variant="accent" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Sheet>
  );
}

function firstFreeSlot(c: Character, s: SheetState, level: number) {
  for (let l = level; l <= c.slots.length; l++) {
    if ((c.slots[l - 1] ?? 0) - (s.slotsUsed[l - 1] ?? 0) > 0) return l;
  }
  return null;
}

export function SpellRow({ c, s, sp, send }: { c: Character; s: SheetState; sp: Spell; send: Send }) {
  const [open, setOpen] = useState(false);
  const slot = sp.level > 0 ? firstFreeSlot(c, s, sp.level) : null;
  const free = sp.freeCast ? resourcesOf(c).find((r) => r.id === sp.freeCast) : undefined;
  const freeLeft = free ? free.max - (s.resUsed[free.id] ?? 0) : 0;
  const d20 = useD20();
  const rollDamage = useDamage();
  const attackMods = useMods("attack");
  const save = sp.save ? `Difficulty ${spellDc(c)} ${abilityName(sp.save)} save` : null;
  const dmg = spellDamage(c, sp, sp.level === 0 ? null : (slot ?? sp.level));
  const rider = !dmg && sp.damage?.trim().startsWith("+") ? sp.damage : null;

  return (
    <div data-find={`spell:${sp.id}`} className="px-3 py-2.5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] font-medium">{sp.name}</span>
            {sp.concentration && (
              <Badge tone="warn">
                <Term k="Concentration" />
              </Badge>
            )}
            {sp.ritual && (
              <Badge>
                <Term k="Ritual" />
              </Badge>
            )}
            {s.concentration === sp.id && <Badge tone="accent">Active</Badge>}
          </div>
          <div className="truncate text-[11px] text-faint">
            {sp.castingTime} / {sp.range}
            {save && ` / ${save}`}
            {dmg?.type && ` / ${dmg.type}`}
            {rider && ` / ${rider}`}
          </div>
        </button>
        {sp.attack && (
          <Btn
            className="w-16 shrink-0 tabular-nums"
            title={`${sp.name} to hit`}
            onClick={() => d20(`${sp.name} to hit`, spellAttack(c) ?? 0, "attack")}
          >
            <Die className="size-3.5 text-accent" />
            {sign((spellAttack(c) ?? 0) + attackMods.flat)}
          </Btn>
        )}
        {dmg && (
          <Btn
            className="min-w-20 shrink-0 whitespace-nowrap tabular-nums"
            title={`${sp.name} damage`}
            onClick={() => rollDamage(`${sp.name} damage`, dmg.expr, dmg.type)}
          >
            <Die sides={mainDie(dmg.expr)} className="size-3.5 text-accent" />
            {dmg.expr}
          </Btn>
        )}
        {free && freeLeft > 0 && (
          <Btn variant="ghost" onClick={() => send({ t: "cast", spellId: sp.id, slot: null, free: free.id })}>
            Free {freeLeft}/{free.max}
          </Btn>
        )}
        {sp.level === 0 ? (
          <Btn onClick={() => send({ t: "cast", spellId: sp.id, slot: null })}>Cast</Btn>
        ) : (
          <Btn disabled={slot === null} onClick={() => slot && send({ t: "cast", spellId: sp.id, slot })}>
            {slot && slot > sp.level ? `Cast at level ${slot}` : "Cast"}
          </Btn>
        )}
      </div>
      {open && <SpellDetails sp={sp} />}
    </div>
  );
}
