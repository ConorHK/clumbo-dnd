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
const RUN = "Running your campaign";
const PLAY = "Playing your character";

// The main path only, in page order; settings explain themselves.
const STEPS: Step[] = [
  { chapter: RUN, when: dm, at: () => href.home, target: "campaigns", title: "Open your campaign", text: "Tap your campaign to start." },
  { chapter: RUN, when: dm, at: dmPage, open: "tab-play", target: "party", title: "Your party", text: "Everyone's health at a glance. Enter damage here." },
  { chapter: RUN, when: dm, at: dmPage, open: "tab-play", target: "new-encounter", title: "Build a fight", text: "Name it, then tap New encounter." },
  { chapter: RUN, when: fight, at: encounterPage, target: "enc-controls", title: "Your fight", text: "Start it at the table once the monsters are in." },
  { chapter: RUN, when: fight, at: encounterPage, target: "enemies", title: "Add the monsters", text: "Tap Add enemies and search the book, like goblin." },
  { chapter: PLAY, when: player, at: () => href.home, target: "characters", title: "Open your character", text: "Tap your character to open the sheet." },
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

// Fixed bars, like the phone tab bar, sit at the bottom whatever the scroll.
function placeOf(target: string) {
  const el = visible(target);
  if (!el) return [Infinity, 0];
  const r = el.getBoundingClientRect();
  if (getComputedStyle(el).position === "fixed") return [Infinity - 1, r.left];
  return [Math.round((r.top + window.scrollY) / 8), r.left];
}

// Reorders this page's steps by where their controls sit, then starts at the top.
function sortPage(page: string) {
  const s = state;
  if (!s || s.sorted.includes(page)) return;
  const pageOf = (p: number) => STEPS[s.order[p]!]!.at?.(s.ctx);
  let a = s.pos;
  let b = s.pos;
  while (a > 0 && pageOf(a - 1) === page) a--;
  while (b < s.order.length - 1 && pageOf(b + 1) === page) b++;
  const place = new Map(s.order.slice(a, b + 1).map((i) => [i, placeOf(STEPS[i]!.target)]));
  const run = [...place.keys()].sort((x, y) => place.get(x)![0]! - place.get(y)![0]! || place.get(x)![1]! - place.get(y)![1]!);
  const order = [...s.order.slice(0, a), ...run, ...s.order.slice(b + 1)];
  let pos = s.dir === 1 ? a : b;
  while (pos >= a && pos <= b && !fits(order[pos]!, s)) pos += s.dir;
  set({ ...s, order, pos, sorted: [...s.sorted, page] });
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
  set({ ctx, order: STEPS.map((_, k) => k), pos: -1, dir: 1, missing: [], sorted: [] });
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
  const index = t && t.pos >= 0 ? stepAt(t) : -1;
  const step = STEPS[index];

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
        if (want) sortPage(want);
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
  }, [index, t?.ctx]);

  useEffect(() => {
    if (!t) return;
    // Doing what a step asks, like opening a campaign, moves the tour on.
    const onHash = () => {
      const m = location.hash.match(/^#\/campaign\/([^/]+)\/encounter\/([^/]+)/);
      if (step?.target === "new-encounter" && m && decodeURIComponent(m[1]!) === t.ctx.campaign) {
        set({ ...t, ctx: { ...t.ctx, encounter: decodeURIComponent(m[2]!) } });
        return move(1);
      }
      const nextIndex = t.order.slice(t.pos + 1).find((k) => fits(k, t));
      const nextAt = nextIndex === undefined ? undefined : STEPS[nextIndex]!.at?.(t.ctx);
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
  const shown = t.order.filter((k) => fits(k, t));
  const n = shown.indexOf(index) + 1;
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
