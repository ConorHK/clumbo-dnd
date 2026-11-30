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
}

interface Step {
  chapter: string;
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

const fight = (x: Ctx) => dm(x) && !!x.encounter;
const PREP = "Before the session";
const RUN = "Running the fight";
const AFTER = "Between sessions";
const READY = "Getting ready";
const TALK = "Exploring";
const FIGHT = "In a fight";
const REST = "After the fight";

// Each part follows one session in order, so every step leads into the next.
const STEPS: Step[] = [
  { chapter: PREP, when: dm, at: () => href.home, target: "campaigns", title: "Open your campaign", text: "Tap your campaign to start getting ready." },
  { chapter: PREP, when: dm, at: dmPage, open: "tab-play", target: "party", title: "Check on the party", text: "See who is still hurt from last time." },
  { chapter: PREP, when: dm, at: dmPage, open: "tab-play", target: "new-encounter", title: "Build tonight's fight", text: "Name it, then tap New encounter." },
  { chapter: PREP, when: fight, at: encounterPage, target: "enemies", title: "Add the monsters", text: "Tap Add enemies and search the book, like goblin." },
  { chapter: PREP, when: fight, at: encounterPage, target: "players-see", title: "Decide what players learn", text: "Hide enemy health or type to keep them guessing." },
  { chapter: RUN, when: fight, at: encounterPage, target: "enc-controls", title: "Start the fight", text: "At the table, tap Start. Players get a banner." },
  { chapter: RUN, when: fight, at: encounterPage, target: "enemy", title: "Players land a hit", text: "Enter the damage on that enemy." },
  { chapter: RUN, when: fight, at: encounterPage, target: "party", title: "Monsters hit back", text: "Enter the damage on that character here." },
  { chapter: RUN, when: fight, at: encounterPage, target: "lookup", title: "Need a party stat?", text: "Search everyone at once, like perception." },
  { chapter: AFTER, when: dm, at: dmPage, open: "tab-settings", target: "members", title: "A new player joins", text: "Add their character and pick who plays it." },
  { chapter: AFTER, when: dm, at: dmPage, open: "tab-settings", target: "expansions", title: "Using more books?", text: "Turn them on for extra spells and items." },
  { chapter: READY, when: player, at: () => href.home, target: "characters", title: "Open your character", text: "Tap your character to get ready." },
  { chapter: TALK, when: player, at: sheet, open: "sheet-tab-skills", target: "skills", title: "The DM asks for a check", text: "Tap the skill they name to roll it." },
  { chapter: TALK, when: player, at: sheet, target: "search", title: "Can't find something?", text: "Search for any stat, spell or item." },
  { chapter: FIGHT, when: player, at: sheet, target: "stats", title: "A fight starts", text: "Tap Initiative to roll for your place in line." },
  { chapter: FIGHT, when: player, at: sheet, open: "sheet-tab-actions", target: "attacks", title: "Your turn", text: "Tap to hit. If it hits, tap damage." },
  { chapter: FIGHT, when: player, at: sheet, target: "tabs", title: "Cast a spell or use an item", text: "Spells and items have their own tabs." },
  { chapter: FIGHT, when: player, at: sheet, target: "hp", title: "You get hit", text: "Enter the damage here. Heal the same way." },
  { chapter: REST, when: player, at: sheet, target: "rest", title: "Catch your breath", text: "Rest to heal and get spell slots back." },
  { chapter: REST, when: player, at: sheet, target: "settings", title: "Rolling real dice?", text: "Switch that on in Settings." },
  { chapter: AFTER, when: (x) => !player(x), at: () => href.home, target: "settings", title: "Rolling real dice?", text: "Switch that on in Settings." },
];

interface State {
  ctx: Ctx;
  i: number;
  dir: 1 | -1;
  // Steps whose control is not on the page, like an enemy row in an empty fight.
  missing: number[];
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

const fits = (i: number, s: State) => !s.missing.includes(i) && (STEPS[i]!.when?.(s.ctx) ?? true);

function skipMissing() {
  if (!state) return;
  set({ ...state, missing: [...state.missing, state.i] });
  move(state.dir);
}

function move(dir: 1 | -1) {
  if (!state) return;
  let j = state.i + dir;
  while (j >= 0 && j < STEPS.length && !fits(j, state)) j += dir;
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
  const ctx: Ctx = { campaign: runs?.id, character: mine?.id };
  if (runs) {
    const list = await fetch(`/api/campaigns/${encodeURIComponent(runs.id)}/encounters`)
      .then((r) => (r.ok ? (r.json() as Promise<{ encounters: Encounter[] }>) : null))
      .catch(() => null);
    ctx.encounter = list?.encounters.sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id;
  }
  set({ ctx, i: -1, dir: 1, missing: [] });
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
        if (now - start > 2000) return skipMissing();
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
      const nextAt = STEPS.slice(t.i + 1).find((_, k) => fits(t.i + 1 + k, t))?.at?.(t.ctx);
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
  const shown = STEPS.map((_, k) => k).filter((k) => fits(k, t));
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
        <div className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider">
          <span className="text-accent">{step.chapter}</span>
          <span className="text-muted">
            {n} of {shown.length}
          </span>
        </div>
        <h3 className="text-[15px] font-semibold">{step.title}</h3>
        <p className="mt-1 text-[14px] leading-relaxed">{step.text}</p>
        <div className="mt-3 flex items-center justify-end gap-2">
          <button type="button" onClick={endTour} className="mr-auto text-[12px] text-muted hover:text-fg">
            Skip tour
          </button>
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
