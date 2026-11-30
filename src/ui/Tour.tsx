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
  // A control to click when the target is hidden, like a tab or the Add enemies button.
  open?: string;
  // The whole page, shown first so the reader sees what the page is for.
  overview?: boolean;
  // Stays right after the step before it when a page's steps are sorted by position.
  follows?: boolean;
  // Typed into the target's box to show how it works.
  type?: string;
  // Moves on once the reader closes what the step points at, like the monster book.
  doneWhenGone?: boolean;
  // Closes an open pop-up first, so the page behind it shows.
  closePopup?: boolean;
  // The control a pointer taps when the reader presses Next, like the link to the next page.
  tap?: (x: Ctx) => string | undefined;
}

const dm = (x: Ctx) => !!x.campaign;
const player = (x: Ctx) => !!x.character;
const dmPage = (x: Ctx) => href.dm(x.campaign!);
const sheet = (x: Ctx) => href.sheet(x.character!);
const encounterPage = (x: Ctx) => href.encounter(x.campaign!, x.encounter!);
const fight = (x: Ctx) => dm(x) && !!x.encounter;
const home = () => href.home;
const RUN = "Running your campaign";
const PLAY = "Playing your character";

// The main path only; each page opens with an overview, then its parts top to bottom.
const STEPS: Step[] = [
  { chapter: RUN, when: dm, at: home, target: "page", overview: true, title: "Your home page", text: "Your campaigns and characters, all in one place." },
  { chapter: RUN, when: dm, at: home, target: "campaigns", tap: (x) => `[data-tour="campaigns"] a[href="${dmPage(x)}"]`, title: "Open your campaign", text: "Tap your campaign to start." },
  { chapter: RUN, when: dm, at: dmPage, open: '[data-tour="tab-play"]', target: "page", overview: true, title: "The DM dashboard", text: "Everything you need to run the table." },
  { chapter: RUN, when: dm, at: dmPage, open: '[data-tour="tab-play"]', target: "party", title: "Your party", text: "Everyone's health at a glance. Enter damage here." },
  { chapter: RUN, when: dm, at: dmPage, open: '[data-tour="tab-play"]', target: "encounters", tap: (x) => (x.encounter ? `[data-tour="encounters"] a[href="${encounterPage(x)}"]` : undefined), title: "Build a fight", text: "Tap a fight to open it, or name a new one." },
  { chapter: RUN, when: fight, at: encounterPage, target: "page", overview: true, title: "Your encounter", text: "One fight: the monsters and the party facing them." },
  { chapter: RUN, when: fight, at: encounterPage, target: "enc-controls", title: "Start the fight", text: "Tap Start at the table once the monsters are in." },
  { chapter: RUN, when: fight, at: encounterPage, closePopup: true, target: "enemies", tap: () => '[data-tour="enemies"] header button', title: "Add the monsters", text: "Add enemies opens the monster book." },
  { chapter: RUN, when: fight, at: encounterPage, follows: true, open: '[data-tour="enemies"] header button', type: "goblin", target: "monster-search", title: "Search the book", text: "Type a name or a kind, like goblin or undead." },
  { chapter: RUN, when: fight, at: encounterPage, follows: true, open: '[data-tour="enemies"] header button', doneWhenGone: true, target: "monster-list", title: "Pick a monster", text: "Tap one to add it, then tap Done." },
  { chapter: RUN, when: fight, at: encounterPage, follows: true, closePopup: true, target: "enemy", title: "Your monster is in", text: "Tap it for its stats. Enter damage as players hit." },
  { chapter: PLAY, when: (x) => player(x) && !dm(x), at: home, target: "page", overview: true, title: "Your home page", text: "Your campaigns and characters, all in one place." },
  { chapter: PLAY, when: player, at: home, target: "characters", tap: (x) => `[data-tour="characters"] a[href="${sheet(x)}"]`, title: "Open your character", text: "Tap your character to open the sheet." },
  { chapter: PLAY, when: player, at: sheet, target: "page", overview: true, title: "Your character sheet", text: "Everything about your character, on one page." },
  { chapter: PLAY, when: player, at: sheet, target: "search", title: "Find anything", text: "Search any stat, spell or item." },
  { chapter: PLAY, when: player, at: sheet, target: "hp", title: "Your health", text: "Track damage and healing here." },
  { chapter: PLAY, when: player, at: sheet, target: "abilities", title: "Roll checks", text: "Tap an ability or skill to roll it." },
  { chapter: PLAY, when: player, at: sheet, target: "tabs", title: "Take actions", text: "Attacks, spells and items live in these tabs." },
];

interface State {
  ctx: Ctx;
  // Step indexes in visiting order; each page's run is sorted top to bottom on arrival.
  order: number[];
  pos: number;
  dir: 1 | -1;
  // Steps whose control is not on the page, like an enemy row in an empty fight.
  missing: number[];
  sorted: string[];
}

const stepAt = (s: State) => s.order[s.pos]!;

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
  set({ ...state, missing: [...state.missing, stepAt(state)] });
  move(state.dir);
}

function move(dir: 1 | -1) {
  if (!state) return;
  let p = state.pos + dir;
  while (p >= 0 && p < state.order.length && !fits(state.order[p]!, state)) p += dir;
  if (p >= state.order.length) return endTour();
  if (p >= 0) set({ ...state, pos: p, dir });
}

const visible = (target: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)].find((el) => el.getClientRects().length > 0 && el.offsetWidth > 0);

// Fixed bars, like the phone tab bar, sit at the bottom whatever the scroll.
function placeOf(i: number): [number, number] {
  const step = STEPS[i]!;
  if (step.overview) return [-Infinity, 0];
  const el = visible(step.target);
  if (!el) return [Infinity, 0];
  const r = el.getBoundingClientRect();
  if (getComputedStyle(el).position === "fixed") return [Number.MAX_VALUE, r.left];
  return [Math.round((r.top + window.scrollY) / 8), r.left];
}

// Reorders this page's steps by where their controls sit, keeping follow-on steps behind their lead.
function sortPage(page: string) {
  const s = state;
  if (!s || s.sorted.includes(page)) return;
  const pageOf = (p: number) => STEPS[s.order[p]!]!.at?.(s.ctx);
  let a = s.pos;
  let b = s.pos;
  while (a > 0 && pageOf(a - 1) === page) a--;
  while (b < s.order.length - 1 && pageOf(b + 1) === page) b++;
  const chains: number[][] = [];
  for (const i of s.order.slice(a, b + 1)) {
    if (STEPS[i]!.follows && chains.length) chains[chains.length - 1]!.push(i);
    else chains.push([i]);
  }
  const place = new Map(chains.map((c) => [c, placeOf(c[0]!)]));
  chains.sort((x, y) => place.get(x)![0] - place.get(y)![0] || place.get(x)![1] - place.get(y)![1]);
  const order = [...s.order.slice(0, a), ...chains.flat(), ...s.order.slice(b + 1)];
  let pos = s.dir === 1 ? a : b;
  while (pos >= a && pos <= b && !fits(order[pos]!, s)) pos += s.dir;
  set({ ...s, order, pos, sorted: [...s.sorted, page] });
}

export function endTour() {
  set(null);
  void markWelcomed();
}

export const tourActive = () => !!state;

let starting = false;

// Picks the DM's campaign, a character the player owns, and an encounter to show.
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
  set({ ctx, order: STEPS.map((_, k) => k), pos: -1, dir: 1, missing: [], sorted: [] });
  move(1);
}

// Types into a box one letter at a time, the way a person would.
function typeInto(el: HTMLElement, text: string) {
  const box = el.querySelector("input");
  if (!box || box.value) return () => {};
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  let k = 0;
  const timer = setInterval(() => {
    k++;
    setValue.call(box, text.slice(0, k));
    box.dispatchEvent(new Event("input", { bubbles: true }));
    if (k >= text.length) clearInterval(timer);
  }, 140);
  return () => clearInterval(timer);
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;

// Waits out the page slide-in so the highlight lands where the control stops.
const sliding = () =>
  document.getAnimations().some((a) => a instanceof CSSAnimation && a.animationName === "page-in" && a.playState === "running");

// Dims the page around one real control and lets taps reach it.
export function TourHost() {
  const t = useSyncExternalStore(subscribe, () => state);
  const [box, setBox] = useState<Box | null>(null);
  const [paused, setPaused] = useState(false);
  const [low, setLow] = useState(false);
  const [ready, setReady] = useState(-1);
  const [tapAt, setTapAt] = useState<{ x: number; y: number } | null>(null);
  const [pressing, setPressing] = useState(false);
  // While the reader types in the highlighted box, its results stay bright and tappable.
  const [engaged, setEngaged] = useState(false);
  const index = t && t.pos >= 0 ? stepAt(t) : -1;
  const step = STEPS[index];

  useEffect(() => {
    if (!t || !step) return;
    setTapAt(null);
    const want = step.at?.(t.ctx);
    if (want && location.hash !== want) location.hash = want;
    if (step.closePopup) document.querySelector<HTMLElement>("[data-modal]")?.click();
    const start = performance.now();
    let seen = false;
    let stopTyping = () => {};
    let raf = 0;
    let last = "";
    let still = 0;
    const behavior: ScrollBehavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const tick = (now: number) => {
      const el = visible(step.target);
      if (!el) {
        if (seen && step.doneWhenGone) return move(1);
        if (step.open) document.querySelector<HTMLElement>(step.open)?.click();
        if (now - start > 2000) return skipMissing();
      } else if (!sliding()) {
        setReady(index);
        const z = Number(document.documentElement.style.zoom) || 1;
        const sel = step.tap?.(t.ctx);
        const tr = sel ? document.querySelector(sel)?.getBoundingClientRect() : undefined;
        const at = tr ? { x: (tr.left + Math.min(tr.width / 2, 80)) / z, y: (tr.top + tr.height / 2) / z } : null;
        setTapAt((p) => (p && at && p.x === at.x && p.y === at.y ? p : at));
        if (want) sortPage(want);
        if (!seen) {
          seen = true;
          if (step.overview) window.scrollTo({ top: 0, behavior });
          else el.scrollIntoView({ block: el.offsetHeight > window.innerHeight ? "start" : "center", behavior });
          if (step.type) stopTyping = typeInto(el, step.type);
        }
        const vh = window.innerHeight / z;
        const r = el.getBoundingClientRect();
        // Tall targets, like a whole page, are framed to the part on screen.
        const top = Math.max(r.top / z - PAD, 4);
        const bottom = Math.min(r.bottom / z + PAD, vh - 4);
        const next = { top, left: r.left / z - PAD, width: r.width / z + PAD * 2, height: Math.max(0, bottom - top) };
        setBox((b) => (b && b.top === next.top && b.left === next.left && b.width === next.width && b.height === next.height ? b : next));
        // The card picks its side once scrolling stops, so it never flips mid-scroll.
        const key = `${next.top},${next.height}`;
        still = key === last ? still + 1 : 0;
        last = key;
        if (still === 3) setLow(next.top + next.height / 2 > vh / 2);
        const popup = document.querySelector("[data-modal]");
        setPaused(!!popup && !popup.contains(el));
        setEngaged(el.contains(document.activeElement) && document.activeElement !== document.body);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stopTyping();
    };
  }, [index, t?.ctx]);

  useEffect(() => {
    if (!t) return;
    // Doing what a step asks, like opening a campaign, moves the tour on.
    const onHash = () => {
      const m = location.hash.match(/^#\/campaign\/([^/]+)\/encounter\/([^/]+)/);
      if (step?.target === "encounters" && m && decodeURIComponent(m[1]!) === t.ctx.campaign) {
        set({ ...t, ctx: { ...t.ctx, encounter: decodeURIComponent(m[2]!) } });
        return move(1);
      }
      const nextIndex = t.order.slice(t.pos + 1).find((k) => fits(k, t));
      const nextAt = nextIndex === undefined ? undefined : STEPS[nextIndex]!.at?.(t.ctx);
      if (nextAt && location.hash === nextAt && step?.at?.(t.ctx) !== nextAt) move(1);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [t, step]);

  useEffect(() => {
    if (!t) setBox(null);
  }, [t]);

  if (!t || !step || paused || !box) return null;
  const shown = t.order.filter((k) => fits(k, t));
  const n = shown.indexOf(index) + 1;
  const last = n === shown.length;
  const block = "pointer-events-auto fixed";

  // Plays a tap on the step's control, then really taps it so the app moves on.
  const next = () => {
    const sel = step.tap?.(t.ctx);
    const el = sel ? document.querySelector<HTMLElement>(sel) : null;
    if (!el) return last ? endTour() : move(1);
    setPressing(true);
    const pos = t.pos;
    setTimeout(() => {
      setPressing(false);
      el.click();
      setTimeout(() => state?.pos === pos && move(1), 150);
    }, 450);
  };

  // The dimming sits under notices so roll results show; the card sits above them.
  return (
    <>
    <div className="fixed inset-0 z-[55]" style={{ pointerEvents: "none" }}>
      {!engaged && (
        <>
          <div className={block} style={{ top: 0, left: 0, right: 0, height: Math.max(0, box.top) }} />
          <div className={block} style={{ top: box.top + box.height, left: 0, right: 0, bottom: 0 }} />
          <div className={block} style={{ top: box.top, left: 0, width: Math.max(0, box.left), height: box.height }} />
          <div className={block} style={{ top: box.top, left: box.left + box.width, right: 0, height: box.height }} />
        </>
      )}
      <div
        className="fixed border-2 border-accent transition-all duration-300"
        style={{ ...box, boxShadow: `0 0 0 9999px rgb(0 0 0 / ${engaged ? 0 : 0.6})` }}
      />
      {tapAt && ready === index && (
        <div aria-hidden className="fixed" style={{ left: tapAt.x, top: tapAt.y }}>
          <span className="tap-ring absolute -left-6 -top-6 size-12 rounded-full border-2 border-accent bg-accent/20" />
          <svg viewBox="0 0 24 24" className={`absolute -left-1 -top-1 size-8 drop-shadow-lg ${pressing ? "tap-press" : "tap-bob"}`}>
            <path d="M5 3v15l4-4 3 7 2.6-1.1-3-7H17z" fill="white" stroke="black" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </div>
      <div
        role="dialog"
        aria-label={step.title}
        className={`${block} ${ready === index ? "" : "invisible"} inset-x-0 z-[65] mx-auto w-[calc(100%-32px)] max-w-sm border border-line bg-panel p-4 shadow-2xl shadow-black/40`}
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
          <Btn variant="accent" disabled={pressing} onClick={next}>
            {last ? "Finish" : "Next"}
          </Btn>
        </div>
      </div>
    </>
  );
}
