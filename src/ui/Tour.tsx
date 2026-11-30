import { useEffect, useState, useSyncExternalStore } from "react";
import { authStore, markWelcomed } from "../model/auth";
import { db, liveCharacters } from "../model/db";
import type { Encounter } from "../model/encounter";
import { Btn } from "./kit";
import { href } from "./route";

interface Ctx {
  campaign?: string;
  character?: string;
  encounter?: string;
  inCampaign?: boolean;
}

interface Step {
  target: string;
  title: string;
  text: string;
  at?: (x: Ctx) => string | undefined;
  when?: (x: Ctx) => boolean;
  open?: string;
}

const dm = (x: Ctx) => !!x.campaign;
const player = (x: Ctx) => !!x.character;
const dmPage = (x: Ctx) => href.dm(x.campaign!);
const sheet = (x: Ctx) => href.sheet(x.character!);
const encounterPage = (x: Ctx) => href.encounter(x.campaign!, x.encounter!);

const STEPS: Step[] = [
  { when: dm, at: () => href.home, target: "campaigns", title: "Your campaigns", text: "Tap a campaign to open its DM dashboard." },
  { when: dm, at: dmPage, open: "tab-play", target: "party", title: "Your party", text: "Tap a character to check hit points and stats." },
  { when: dm, at: dmPage, open: "tab-play", target: "lookup", title: "Party lookup", text: "Search one stat across everyone. Try perception." },
  { when: dm, at: dmPage, open: "tab-play", target: "encounters", title: "Encounters", text: "Plan your fights here before the session." },
  { when: dm, at: dmPage, open: "tab-play", target: "new-encounter", title: "Build a fight", text: "Type a name, then tap New encounter." },
  { when: (x) => dm(x) && !!x.encounter, at: encounterPage, target: "enemies", title: "Add enemies", text: "Tap Add enemies to pick monsters from the book." },
  { when: (x) => dm(x) && !!x.encounter, at: encounterPage, target: "enc-controls", title: "Start the fight", text: "Start it and players see it on their sheets." },
  { when: dm, at: dmPage, open: "tab-settings", target: "members", title: "Campaign settings", text: "Add characters and pick who plays each one." },
  { when: dm, at: dmPage, open: "tab-settings", target: "effects", title: "Spell effects", text: "Play a sound and confetti when someone casts a spell." },
  { when: dm, at: dmPage, open: "tab-settings", target: "expansions", title: "Expansions", text: "Turn on extra books for more spells and items." },
  { when: player, at: () => href.home, target: "characters", title: "Your characters", text: "Tap a character to open the sheet." },
  { when: player, at: sheet, target: "search", title: "Search", text: "Find any stat, spell or item. Try it." },
  { when: player, at: sheet, target: "stats", title: "Key numbers", text: "Armor Class, speed and more. Tap Initiative to roll." },
  { when: player, at: sheet, target: "hp", title: "Hit points", text: "Enter damage or healing here." },
  { when: player, at: sheet, target: "abilities", title: "Abilities", text: "Tap an ability to roll a check." },
  { when: player, at: sheet, open: "sheet-tab-skills", target: "skills", title: "Skills", text: "Tap a skill to roll it." },
  { when: player, at: sheet, open: "sheet-tab-actions", target: "attacks", title: "Attacks", text: "Tap the buttons to roll to hit and damage." },
  { when: player, at: sheet, target: "tabs", title: "More pages", text: "Spells, items and features live in these tabs." },
  { when: player, at: sheet, target: "rest", title: "Rests", text: "Rest to get hit points and spell slots back." },
  { when: (x) => player(x) && !!x.inCampaign, at: sheet, target: "campaign", title: "Campaign", text: "Go back to your campaign and party." },
  { at: () => href.home, target: "settings", title: "Settings", text: "Change dice, text size and theme here." },
];

interface State {
  ctx: Ctx;
  i: number;
  dir: 1 | -1;
}

let state: State | null = null;
const listeners = new Set<() => void>();
const set = (next: State | null) => {
  state = next;
  for (const f of listeners) f();
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

const fits = (i: number, ctx: Ctx) => STEPS[i]!.when?.(ctx) ?? true;

function move(dir: 1 | -1) {
  if (!state) return;
  let j = state.i + dir;
  while (j >= 0 && j < STEPS.length && !fits(j, state.ctx)) j += dir;
  if (j >= STEPS.length) return endTour();
  if (j >= 0) set({ ...state, i: j, dir });
}

export function endTour() {
  set(null);
  void markWelcomed();
}

export const tourActive = () => !!state;

// Picks the DM's campaign, a character the player owns, and an encounter to show.
let starting = false;

export async function startTour() {
  const user = authStore.get().user;
  if (!user || state || starting) return;
  starting = true;
  try {
    await begin(user.id);
  } finally {
    starting = false;
  }
}

async function begin(userId: string) {
  const campaigns = (await db.campaigns.toArray()).filter((c) => !c.deleted);
  const own = (await liveCharacters()).filter((c) => c.owner === userId);
  const runs = campaigns.find((c) => c.dm === userId);
  const inCamp = (id: string) => campaigns.some((c) => c.members.includes(id));
  const mine = own.find((c) => inCamp(c.id)) ?? own[0];
  const ctx: Ctx = { campaign: runs?.id, character: mine?.id, inCampaign: !!mine && inCamp(mine.id) };
  if (runs) {
    const list = await fetch(`/api/campaigns/${encodeURIComponent(runs.id)}/encounters`)
      .then((r) => (r.ok ? (r.json() as Promise<{ encounters: Encounter[] }>) : null))
      .catch(() => null);
    ctx.encounter = list?.encounters.sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id;
  }
  set({ ctx, i: -1, dir: 1 });
  move(1);
}

const visible = (target: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)].find((el) => el.getClientRects().length > 0 && el.offsetWidth > 0);

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;

// Dims the page around one real control and lets taps reach it.
export function TourHost() {
  const t = useSyncExternalStore(subscribe, () => state);
  const [box, setBox] = useState<Box | null>(null);
  const [paused, setPaused] = useState(false);
  const step = t ? STEPS[t.i] : undefined;

  useEffect(() => {
    if (!t || !step) return;
    setBox(null);
    const want = step.at?.(t.ctx);
    if (want && location.hash !== want) location.hash = want;
    const start = performance.now();
    let scrolled = false;
    let raf = 0;
    const tick = (now: number) => {
      const el = visible(step.target);
      if (!el) {
        if (step.open) document.querySelector<HTMLElement>(`[data-tour="${step.open}"]`)?.click();
        if (now - start > 3000) return move(t.dir);
      } else {
        if (!scrolled) {
          el.scrollIntoView({ block: "center" });
          scrolled = true;
        }
        const z = Number(document.documentElement.style.zoom) || 1;
        const r = el.getBoundingClientRect();
        const next = { top: r.top / z - PAD, left: r.left / z - PAD, width: r.width / z + PAD * 2, height: r.height / z + PAD * 2 };
        setBox((b) => (b && b.top === next.top && b.left === next.left && b.width === next.width && b.height === next.height ? b : next));
        setPaused(!!document.querySelector("[data-modal]"));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [t?.i, t?.ctx]);

  useEffect(() => {
    if (!t) return;
    // Doing what a step asks, like opening a campaign, moves the tour on.
    const onHash = () => {
      const m = location.hash.match(/^#\/campaign\/([^/]+)\/encounter\/([^/]+)/);
      if (step?.target === "new-encounter" && m && decodeURIComponent(m[1]!) === t.ctx.campaign) {
        set({ ...t, ctx: { ...t.ctx, encounter: decodeURIComponent(m[2]!) } });
        return move(1);
      }
      const nextAt = STEPS.slice(t.i + 1).find((_, k) => fits(t.i + 1 + k, t.ctx))?.at?.(t.ctx);
      if (nextAt && location.hash === nextAt && step?.at?.(t.ctx) !== nextAt) move(1);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && endTour();
    window.addEventListener("hashchange", onHash);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("keydown", onKey);
    };
  }, [t, step]);

  if (!t || !step || paused || !box) return null;
  const shown = STEPS.map((_, k) => k).filter((k) => fits(k, t.ctx));
  const n = shown.indexOf(t.i) + 1;
  const last = n === shown.length;
  const z = Number(document.documentElement.style.zoom) || 1;
  const vh = window.innerHeight / z;
  const low = box.top + box.height / 2 > vh / 2;
  const block = "pointer-events-auto fixed";

  return (
    <div className="fixed inset-0 z-[55]" style={{ pointerEvents: "none" }}>
      <div className={block} style={{ top: 0, left: 0, right: 0, height: Math.max(0, box.top) }} />
      <div className={block} style={{ top: box.top + box.height, left: 0, right: 0, bottom: 0 }} />
      <div className={block} style={{ top: box.top, left: 0, width: Math.max(0, box.left), height: box.height }} />
      <div className={block} style={{ top: box.top, left: box.left + box.width, right: 0, height: box.height }} />
      <div className="fixed border-2 border-accent transition-all duration-200" style={{ ...box, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.6)" }} />

      <div
        role="dialog"
        aria-label={step.title}
        className={`${block} inset-x-0 mx-auto w-[calc(100%-32px)] max-w-sm border border-line bg-panel p-4 shadow-2xl shadow-black/40`}
        style={low ? { top: "max(1rem, env(safe-area-inset-top))" } : { bottom: "max(1rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted">
          <span>
            {n} of {shown.length}
          </span>
          <button type="button" onClick={endTour} className="normal-case tracking-normal hover:text-fg">
            Skip tour
          </button>
        </div>
        <h3 className="text-[15px] font-semibold">{step.title}</h3>
        <p className="mt-1 text-[14px] leading-relaxed">{step.text}</p>
        <div className="mt-3 flex justify-end gap-2">
          {n > 1 && (
            <Btn variant="ghost" onClick={() => move(-1)}>
              Back
            </Btn>
          )}
          <Btn variant="accent" onClick={() => (last ? endTour() : move(1))}>
            {last ? "Finish" : "Next"}
          </Btn>
        </div>
      </div>
    </div>
  );
}
