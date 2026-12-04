import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, liveEvents, push, seed, undo, undoLast } from "../model/db";
import { scheduleSync, startSync } from "../model/sync";
import { derive, describe } from "../model/reduce";
import type { Character, Ev } from "../model/types";
import { ToastHost, useToast } from "./toast";
import { TipHost } from "./tips";
import { TourHost } from "./Tour";
import { SheetProvider } from "./roller";
import { Header } from "./Header";
import { Hp, Inspiration } from "./Hp";
import { Abilities, SavesSkills } from "./Abilities";
import { Actions } from "./Actions";
import { Spells, isReady } from "./Spells";
import { Flash, SheetSearch, visibleFind } from "./Search";
import { buildIndex, type Entry } from "../model/search";
import { Inventory } from "./Inventory";
import { Features } from "./Features";
import { Home } from "./Home";
import { CampaignPage, DmPage } from "./Campaign";
import { EncounterPage } from "./Encounter";
import { EncounterBanner } from "./Turn";
import { MapBanner } from "./Maps";
import { href, useRoute } from "./route";
import { SignIn } from "./SignIn";
import { Create } from "./Create";
import { Admin } from "./Admin";
import { loadAuth, useAuth } from "../model/auth";
import { canEditCharacter } from "../model/perm";
import { onCast } from "./celebrate";

export type Send = (ev: Ev) => void;

const TABS = [
  { id: "actions", label: "Actions" },
  { id: "spells", label: "Spells" },
  { id: "inventory", label: "Inventory" },
  { id: "features", label: "Features" },
  { id: "skills", label: "Skills", mobileOnly: true },
] as const;

type Tab = (typeof TABS)[number]["id"];

export function App() {
  const auth = useAuth();
  useEffect(() => {
    loadAuth();
  }, []);
  const admin = !!auth.user?.admin;
  useEffect(() => {
    if (auth.status === "signedIn") (admin ? seed() : Promise.resolve()).then(startSync);
  }, [auth.status, admin]);
  const route = useRoute();
  if (auth.status === "loading") return null;
  if (auth.status !== "signedIn") return <SignIn />;
  return (
    <ToastHost>
      <RefusedNotice />
      <TourHost />
      <TipHost>
        {route.page === "sheet" ? (
          <SheetById id={route.id} />
        ) : route.page === "campaign" ? (
          <CampaignPage id={route.id} />
        ) : route.page === "dm" ? (
          <DmPage id={route.id} />
        ) : route.page === "encounter" ? (
          <EncounterPage campaignId={route.campaign} id={route.id} />
        ) : route.page === "create" ? (
          <Create campaignId={route.campaign} />
        ) : route.page === "admin" ? (
          <Admin />
        ) : (
          <Home />
        )}
      </TipHost>
    </ToastHost>
  );
}

function RefusedNotice() {
  const toast = useToast();
  useEffect(() => {
    const onRefused = () => toast({ text: "Change undone: you can't edit that." });
    window.addEventListener("clumbo:refused", onRefused);
    return () => window.removeEventListener("clumbo:refused", onRefused);
  }, [toast]);
  return null;
}

function SheetById({ id }: { id: string }) {
  const c = useLiveQuery(() => db.characters.get(id), [id]);
  if (c === undefined) return null;
  if (c.deleted) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-6 text-[13px] text-muted">
        This character was deleted.{" "}
        <a href={href.home} className="text-accent">
          Back home
        </a>
      </div>
    );
  }
  return <CharacterSheet key={c.id} c={c} />;
}

function CharacterSheet({ c }: { c: Character }) {
  const rows = useLiveQuery(() => liveEvents(c.id), [c.id]);
  const s = useMemo(
    () =>
      derive(
        c,
        (rows ?? []).map((r) => r.ev),
      ),
    [c, rows],
  );
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("actions");
  const mainRef = useRef<HTMLElement>(null);
  const [hold, setHold] = useState(0);

  const neededHeight = () => {
    const el = mainRef.current;
    if (!el) return 0;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const below = document.documentElement.scrollHeight - (top + el.offsetHeight);
    return Math.max(0, window.scrollY + window.innerHeight - top - below);
  };

  const switchTab = (t: Tab) => {
    setHold(neededHeight());
    setTab(t);
  };

  const pickTab = (t: Tab) => {
    const r = mainRef.current?.getBoundingClientRect();
    const seen = r ? Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0) : window.innerHeight;
    switchTab(t);
    if (seen >= window.innerHeight * 0.2) return;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    requestAnimationFrame(() => mainRef.current?.scrollIntoView({ behavior, block: "start" }));
  };

  const index = useMemo(() => buildIndex(c, s, (id) => s.spells.some((sp) => sp.id === id && isReady(sp, s, c))), [c, s]);
  const [flash, setFlash] = useState<{ key: string; label: string; n: number } | null>(null);
  const find = (e: Entry) => {
    if (!visibleFind(e.key) && e.tab) switchTab(e.tab);
    setFlash({ key: e.key, label: e.label, n: Date.now() });
  };

  const holding = hold > 0;
  const shrinkHold = useEffectEvent(() => setHold((h) => Math.min(h, neededHeight())));
  useEffect(() => {
    if (!holding) return;
    const onScroll = () => shrinkHold();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [holding]);

  const auth = useAuth();
  const campaigns = useLiveQuery(() => db.campaigns.toArray(), []) ?? [];
  const editable = !!auth.user && canEditCharacter(auth.user, c, campaigns);
  const campaign = campaigns.find((x) => !x.deleted && x.members.includes(c.id));

  const send: Send = (ev) => {
    if (!editable) {
      toast({ text: "View only. Only the owner or DM can change this." });
      return;
    }
    push(c.id, ev).then((id) => {
      scheduleSync();
      toast({ text: describe(c, ev, s), undo: () => undo(id).then(() => scheduleSync()) });
    });
    if (ev.t === "cast") onCast(campaign, s.spells.find((sp) => sp.id === ev.spellId)?.name ?? "");
  };

  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        const last = await undoLast(c.id);
        if (last) {
          scheduleSync();
          toast({ text: `Undid: ${describe(c, last.ev, s)}` });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [c, s, toast]);

  if (!rows) return null;

  const panel = (id: Tab) => {
    switch (id) {
      case "actions":
        return <Actions c={c} s={s} send={send} />;
      case "spells":
        return <Spells c={c} s={s} send={send} />;
      case "inventory":
        return <Inventory s={s} send={send} charId={c.id} />;
      case "features":
        return <Features c={c} s={s} send={send} editable={editable} />;
      case "skills":
        return <SavesSkills c={c} />;
    }
  };

  return (
    <SheetProvider value={s}>
      <div data-tour="page" className="mx-auto max-w-6xl px-4 2xl:max-w-[1600px] pb-28 pt-[max(1rem,env(safe-area-inset-top))] lg:pb-10">
        <a
          href={!campaign ? href.home : campaign.dm === auth.user?.id ? href.dm(campaign.id) : href.campaign(campaign.id)}
          title={campaign?.name}
          data-tour="campaign"
          className="mb-3 block w-[78px] whitespace-nowrap text-center text-[12px] text-muted hover:text-fg"
        >
          {campaign ? "Campaign" : "Home"}
        </a>
        {flash && <Flash key={flash.n} target={flash.key} label={flash.label} onDone={() => setFlash(null)} />}
        {!editable && (
          <div className="mb-3 border border-line bg-raised px-3 py-2 text-[13px] text-muted">
            You are viewing {c.name}. Only the owner or the DM can make changes.
          </div>
        )}
        <Header c={c} s={s} send={send} editable={editable} search={<SheetSearch index={index} onPick={find} />} />
        {editable && <EncounterBanner c={c} s={s} send={send} />}
        {editable && <MapBanner c={c} />}
        <div className="mt-4 grid gap-4 lg:grid-cols-[360px_1fr] 2xl:grid-cols-[360px_360px_1fr]">
          <aside className="flex flex-col gap-4">
            <Hp c={c} s={s} send={send} />
            <div className="2xl:hidden">
              <Inspiration s={s} send={send} />
            </div>
            <Abilities c={c} />
            <div className="hidden lg:block 2xl:hidden">
              <SavesSkills c={c} />
            </div>
            <div className="hidden 2xl:block">
              <SavesSkills c={c} parts="saves" />
            </div>
          </aside>
          <aside className="hidden 2xl:flex 2xl:flex-col 2xl:gap-4">
            <Inspiration s={s} send={send} />
            <SavesSkills c={c} parts="skills" />
          </aside>
          <main ref={mainRef} className="min-w-0 scroll-mt-3" style={hold ? { minHeight: hold } : undefined}>
            <nav
              data-tour="tabs"
              className="sticky top-0 z-30 -mx-4 mb-3 hidden border-b border-line bg-bg/90 px-4 backdrop-blur lg:mx-0 lg:flex lg:px-0"
            >
              {TABS.filter((t) => !("mobileOnly" in t)).map((t) => (
                <TabButton key={t.id} active={tab === t.id} onClick={() => pickTab(t.id)}>
                  {t.label}
                </TabButton>
              ))}
            </nav>
            {panel(tab)}
          </main>
        </div>
        <nav
          data-tour="tabs"
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              data-tour={`sheet-tab-${t.id}`}
              type="button"
              onClick={() => pickTab(t.id)}
              className={`flex-1 py-3 text-xs font-medium ${tab === t.id ? "text-fg" : "text-faint"}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </SheetProvider>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px h-[41px] border-b-2 px-3 text-[13px] font-medium transition-colors ${
        active ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}
