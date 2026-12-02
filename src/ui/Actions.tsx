import { useState, type ReactNode } from "react";
import type { Attack, Character, Item } from "../model/types";
import type { SheetState } from "../model/reduce";
import { abilityMod, attacksPerAction, hasDice, mainDie, profBonus, roll as rollExpr, sign, type Roll } from "../model/rules";
import { critExpr, ridersFor, type Rider } from "../model/riders";
import type { Send } from "./App";
import { Btn, Card, Sheet } from "./kit";
import { Die } from "./dice";
import { Term, useTip } from "./tips";
import { useRoll, useShowRoll, useToast } from "./toast";
import { sumParts, useAppRolls } from "./dicePref";
import { liveAttack, masteryOf, unarmedDc, weaponAttacks } from "../model/items";
import { ModeTags, useD20, useMods } from "./roller";
import { BONUS_ACTION, REACTION, featuresUsing, isBonus, isReaction, itemsUsing } from "../model/actions";
import { SpellRow, isReady } from "./Spells";
import { ItemEditor } from "./ItemEditor";
import { ItemInfo } from "./itemKit";

const OPPORTUNITY = {
  name: "Opportunity Attack",
  text: "When an enemy you can see leaves your reach, make one melee attack against it.",
};

const usesOf = (c: Character, s: SheetState, re: RegExp) => [
  ...featuresUsing(c, s, re),
  ...itemsUsing(s, re).map((i) => ({ name: i.name, text: i.description ?? "" })),
];

export function Actions({ c, s, send }: { c: Character; s: SheetState; send: Send }) {
  const ready = s.spells.filter((x) => isReady(x, s, c));
  const cantrips = ready.filter((x) => x.level === 0 && !isBonus(x.castingTime) && !isReaction(x.castingTime));
  const bonusSpells = ready.filter((x) => isBonus(x.castingTime));
  const reactionSpells = ready.filter((x) => isReaction(x.castingTime));
  const bonusUses = usesOf(c, s, BONUS_ACTION);
  const reactionUses = usesOf(c, s, REACTION);
  return (
    <div className="flex flex-col gap-4">
      <AttackCard c={c} s={s} send={send} />
      {cantrips.length > 0 && (
        <Card title={<Term k="Cantrips" />}>
          <div className="divide-y divide-line">
            {cantrips.map((sp) => (
              <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
            ))}
          </div>
        </Card>
      )}
      {bonusSpells.length + bonusUses.length > 0 && (
        <Card title={<Term k="Bonus Actions" />}>
          <div className="divide-y divide-line">
            {bonusSpells.map((sp) => (
              <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
            ))}
            {bonusUses.map((u) => (
              <UseRow key={u.name} name={u.name} text={u.text} />
            ))}
          </div>
        </Card>
      )}
      <Card title={<Term k="Reactions" />}>
        <div className="divide-y divide-line">
          <UseRow name={OPPORTUNITY.name} text={OPPORTUNITY.text} />
          {reactionSpells.map((sp) => (
            <SpellRow key={sp.id} c={c} s={s} sp={sp} send={send} />
          ))}
          {reactionUses.map((u) => (
            <UseRow key={u.name} name={u.name} text={u.text} />
          ))}
        </div>
      </Card>
    </div>
  );
}

function UseRow({ name, text }: { name: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="block w-full px-3 py-2.5 text-left">
      <span className="block text-[13px] font-medium">{name}</span>
      <span className={`block text-[12px] text-muted ${open ? "" : "truncate"}`}>{text}</span>
    </button>
  );
}

export function AttackCard({ c, s, send, readyOnly }: { c: Character; s: SheetState; send: Send; readyOnly?: boolean }) {
  const roll = useRoll();
  const showRoll = useShowRoll();
  const d20 = useD20();
  const toast = useToast();
  const appRolls = useAppRolls();
  const perAction = attacksPerAction(c);
  const tip = useTip();
  const riders = ridersFor(c, s);
  const [rolling, setRolling] = useState<{ name: string; damage: string; type: string } | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [editing, setEditing] = useState<Item | null>(null);
  const live = riders.filter((r) => r.spellId && s.concentration === r.spellId);
  const offered = riders.filter((r) => !r.spellId || s.concentration === r.spellId);

  const rollDamage = (a: { name: string; damage: string; type: string }, picked: Rider[], crit: boolean) => {
    const parts = [
      { expr: a.damage, type: a.type, source: "" },
      ...picked.map((r) => ({ expr: r.dice, type: r.type ?? a.type, source: r.name })),
    ].map((p) => ({ ...p, expr: crit ? critExpr(p.expr) : p.expr }));
    if (!appRolls) {
      const types = [...new Set(parts.map((p) => p.type).filter(Boolean))].map((t) => `${t[0]!.toUpperCase()}${t.slice(1)}`);
      const sum = sumParts(parts.map((p) => p.expr));
      toast({
        text: `${a.name} damage${crit ? " (critical)" : ""}`,
        detail: types.length ? `${types.join(" + ")} damage` : undefined,
        hint: { roll: sum.dice ? `Roll ${sum.dice}` : `Deal ${sum.flat}`, add: sum.dice ? sum.flat : 0, sides: sum.sides },
        ms: 8000,
      });
      return;
    }
    if (!crit && picked.length === 0) {
      roll(`${a.name} damage`, a.damage);
      return;
    }
    const rolls = parts.map((p) => rollExpr(p.expr));
    const result: Roll = {
      expr: parts.map((p) => p.expr).join("+"),
      dice: rolls.flatMap((r) => r.dice),
      total: rolls.reduce((sum, r) => sum + r.total, 0),
    };
    const breakdown = parts.map((p, i) => `${rolls[i]!.total} ${p.type}${p.source ? ` (${p.source})` : ""}`).join(" + ");
    showRoll(`${a.name} damage${crit ? " (critical)" : ""}`, result, [breakdown]);
  };

  const extra = live.map((r) => `+${r.dice}`).join(" ");
  const attackMods = useMods("attack");

  const str = abilityMod(c, "str");
  const basicUnarmed = c.attacks.some((a) => /^unarmed strike/i.test(a.name))
    ? []
    : [
        {
          name: "Unarmed Strike",
          bonus: profBonus(c.level) + str,
          damage: String(Math.max(1, 1 + str)),
          type: "bludgeoning",
          range: "5 ft",
        } as Attack,
      ];
  const attacks = [...c.attacks.map((a) => liveAttack(c, s.items, a)), ...weaponAttacks(c, s.items), ...basicUnarmed]
    .map((a) => {
      const item = a.itemId ? s.items.find((i) => i.id === a.itemId) : undefined;
      const ready = !a.itemId || (!!item?.equipped && item.qty > 0);
      return { a, item, ready };
    })
    .filter((x) => (!x.a.itemId || x.item) && (!readyOnly || x.ready))
    .sort((x, y) => Number(y.ready) - Number(x.ready));

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Attacks"
        tour="attacks"
        right={
          <span className="flex gap-3 text-[11px] text-faint">
            <span className="w-16 text-center">
              <Term k="To Hit">To hit</Term>
            </span>
            <span className="w-24 text-center">
              <Term k="Damage" />
            </span>
          </span>
        }
      >
        {perAction.feature && (
          <p className="border-b border-line bg-accent/10 px-3 py-2 text-[13px]">
            <button
              type="button"
              className="cursor-help font-semibold underline decoration-faint decoration-dotted underline-offset-2"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => tip(e.currentTarget, perAction.feature!.name, perAction.feature!.text)}
            >
              {perAction.feature.name}
            </button>
            {perAction.feature.source && <span className="text-muted"> ({perAction.feature.source})</span>}: Make {perAction.count} attacks when you
            take the <Term k="Attack action">Attack action</Term>.
          </p>
        )}
        <div className="divide-y divide-line">
          {attacks.map(({ a, item, ready }) => {
            const unarmed = /^unarmed strike/i.test(a.name);
            const mastery = masteryOf(c, a, item);
            const rowKey = `${a.itemId ?? ""}:${a.name}`;
            const open = openRow === rowKey;
            return (
              <div key={rowKey} data-find={`attack:${a.name}`} className="px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenRow(open ? null : rowKey)}
                    className={`min-w-0 flex-1 text-left ${ready ? "" : "opacity-50"}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium">{a.name}</span>
                      {ready && <ModeTags kind="attack" />}
                    </div>
                    <div className="text-[11px] text-faint">
                      {ready ? `${a.range} / ${a.type}` : item && item.qty === 0 ? "None left" : "Not equipped"}
                      {mastery && <span className="text-accent"> / {mastery.name}</span>}
                      {unarmed && <span className="text-accent"> / Grapple, Shove</span>}
                    </div>
                  </button>
                  {!ready && item && item.qty > 0 && (
                    <Btn variant="ghost" className="h-7 text-accent" onClick={() => send({ t: "itemEquip", id: item.id, on: true, name: item.name })}>
                      Equip
                    </Btn>
                  )}
                  <Btn className="w-16 tabular-nums" disabled={!ready} onClick={() => d20(`${a.name} to hit`, a.bonus, "attack")}>
                    <IconLabel icon={<Die className="text-accent" />}>{sign(a.bonus + attackMods.flat)}</IconLabel>
                  </Btn>
                  <Btn
                    className="min-w-24 whitespace-nowrap tabular-nums"
                    disabled={!ready}
                    onClick={() => (offered.length ? setRolling(a) : rollDamage(a, [], false))}
                  >
                    {hasDice(a.damage) ? (
                      <IconLabel icon={<Die sides={mainDie(a.damage)} className="text-accent" />}>
                        {a.damage}
                        {extra && <span className="text-accent"> {extra}</span>}
                      </IconLabel>
                    ) : (
                      <>
                        {sign(rollExpr(a.damage).total)}
                        {extra && <span className="text-accent"> {extra}</span>}
                      </>
                    )}
                  </Btn>
                </div>
                {open && (mastery || unarmed) && (
                  <div className="flex flex-col gap-1.5 pt-2 text-[12px]">
                    {mastery && (
                      <p>
                        <b className="font-semibold">{mastery.name}</b> <span className="text-muted">(weapon mastery): {mastery.text}</span>
                      </p>
                    )}
                    {unarmed && (
                      <>
                        <p className="text-muted">
                          Instead of dealing damage, an Unarmed Strike can grab or shove a creature within 5 ft that is no more than one size larger
                          than you.
                        </p>
                        <p>
                          <b className="font-semibold">Grapple</b>{" "}
                          <span className="text-muted">
                            (needs a free hand): the target makes a Strength or Dexterity save, its choice, difficulty {unarmedDc(c)}. On a fail it is
                            Grappled.
                          </span>
                        </p>
                        <p>
                          <b className="font-semibold">Shove</b>
                          <span className="text-muted">
                            : the target makes a Strength or Dexterity save, its choice, difficulty {unarmedDc(c)}. On a fail, push it 5 ft away or
                            knock it Prone.
                          </span>
                        </p>
                      </>
                    )}
                  </div>
                )}
                {open && ready && hasDice(a.damage) && (
                  <div className="pt-2">
                    <Btn className="h-7" onClick={() => rollDamage(a, live, true)}>
                      Critical hit damage: {critExpr(a.damage)}
                    </Btn>
                  </div>
                )}
                {open && item && <ItemInfo i={item} onEdit={() => setEditing(item)} />}
              </div>
            );
          })}
        </div>
      </Card>
      {editing && (
        <ItemEditor
          item={editing}
          onClose={() => setEditing(null)}
          onSave={(item) => {
            send({ t: "itemUpdate", item });
            setEditing(null);
          }}
        />
      )}
      {rolling && (
        <DamagePanel
          attack={rolling}
          riders={offered}
          onClose={() => setRolling(null)}
          onRoll={(picked, crit) => {
            rollDamage(rolling, picked, crit);
            setRolling(null);
          }}
        />
      )}
    </div>
  );
}

function IconLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="grid w-full grid-cols-[14px_1fr] items-center gap-1.5 text-left">
      <span className="flex justify-center">{icon}</span>
      <span>{children}</span>
    </span>
  );
}

function DamagePanel({
  attack,
  riders,
  onRoll,
  onClose,
}: {
  attack: { name: string; damage: string; type: string };
  riders: Rider[];
  onRoll: (picked: Rider[], crit: boolean) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string[]>(riders.filter((r) => r.spellId).map((r) => r.id));
  const [crit, setCrit] = useState(false);
  const chosen = riders.filter((r) => picked.includes(r.id));
  const dice = (e: string) => (crit ? critExpr(e) : e);
  const label = [dice(attack.damage), ...chosen.map((r) => `+${dice(r.dice)}`)].join(" ");
  const flip = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <Sheet open onClose={onClose} title={`Roll ${attack.name} damage`}>
      <div className="flex flex-col divide-y divide-line border border-line">
        {riders.map((r) => (
          <label key={r.id} className="flex cursor-pointer items-start gap-3 px-3 py-2.5">
            <input type="checkbox" className="mt-0.5 size-4" checked={picked.includes(r.id)} onChange={() => flip(r.id)} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium">
                {r.name}{" "}
                <span className="text-accent">
                  +{r.dice}
                  {r.type ? ` ${r.type}` : ""}
                </span>
              </span>
              <span className="block text-[12px] text-muted">
                {r.text}
                {r.oncePerTurn ? " Once per turn." : ""}
              </span>
            </span>
          </label>
        ))}
        <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5">
          <input type="checkbox" className="mt-0.5 size-4" checked={crit} onChange={() => setCrit(!crit)} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium text-danger">Critical hit</span>
            <span className="block text-[12px] text-muted">You rolled a natural 20 to hit. Every damage die is doubled.</span>
          </span>
        </label>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn variant="accent" className="h-10 px-4 text-[14px]" onClick={() => onRoll(chosen, crit)}>
          Roll {label}
        </Btn>
      </div>
    </Sheet>
  );
}
