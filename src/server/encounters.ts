import type { Database } from "bun:sqlite";
import type { Campaign, Character, Item } from "../model/types";
import { inCampaign, isDm, type User } from "../model/perm";
import { placeSlot, playerView, revealerOf, validInit, type Act, type Encounter } from "../model/encounter";
import { err } from "./http";
import type { Audit } from "./audit";

interface Lookup {
  campaign: (id: string) => Campaign | null;
  character: (id: string) => Character | null;
  characters: () => Character[];
  changed: (campaignId: string) => void;
}

const MAX_BYTES = 2_000_000;

export function encounterStore(db: Database, look: Lookup, audit: Audit = () => {}) {
  db.exec("create table if not exists encounters (id text primary key, campaign_id text not null, body text not null)");
  const byCampaign = db.query<{ body: string }, [string]>("select body from encounters where campaign_id = ?");
  const get = db.query<{ body: string }, [string]>("select body from encounters where id = ?");
  const put = db.query("insert or replace into encounters (id, campaign_id, body) values ($id, $cid, $body)");
  const remove = db.query("delete from encounters where id = ?");

  const load = (id: string) => {
    const row = get.get(id);
    return row ? (JSON.parse(row.body) as Encounter) : null;
  };
  const save = (e: Encounter) => {
    e.updatedAt = Math.max(Date.now(), (e.updatedAt ?? 0) + 1);
    put.run({ id: e.id, cid: e.campaignId, body: JSON.stringify(e) });
    look.changed(e.campaignId);
  };
  const mine = (u: User, camp: Campaign) =>
    look
      .characters()
      .filter((c) => c.owner === u.id && camp.members.includes(c.id))
      .map((c) => c.id);

  async function act(u: User, e: Encounter, camp: Campaign, a: Act) {
    if (e.state !== "open") return err("This encounter is not running.", 409);
    const ch = look.character(a.charId);
    if (!ch || !camp.members.includes(ch.id) || (ch.owner !== u.id && !isDm(u, camp))) {
      return err("Pick one of your characters in this campaign.", 403);
    }
    const out: { item?: Item; gold?: number } = {};
    const enemyName = (id: string) => e.enemies.find((x) => x.id === id)?.name ?? "an enemy";
    if (a.kind === "unmark") e.marks = e.marks.filter((m) => m.charId !== ch.id);
    else if (a.kind === "init") {
      if (!validInit(a.init)) return err("Enter a whole number for initiative.", 400);
      e.order = placeSlot(e.order ?? [], { id: ch.id, kind: "char", name: ch.name, init: a.init });
    } else if (a.kind === "mark") {
      const r = revealerOf(ch);
      const enemy = e.enemies.find((x) => x.id === a.enemyId && !x.hidden && !x.ally);
      if (!r) return err(`${ch.name} has no feature that reveals this.`, 403);
      if (!enemy) return err("That enemy is gone.", 404);
      e.marks = [...e.marks.filter((m) => m.charId !== ch.id), { charId: ch.id, enemyId: enemy.id, feature: r.feature }];
    } else {
      const enemy = e.enemies.find((x) => x.id === a.enemyId && !x.hidden && !x.ally);
      if (!enemy || enemy.hp > 0) return err("Defeat this enemy before looting it.", 409);
      if (a.gold) {
        if (!enemy.gold) return err("Someone already took the gold.", 409);
        out.gold = enemy.gold;
        enemy.gold = 0;
      } else {
        const item = enemy.loot.find((i) => i.id === a.itemId);
        if (!item) return err("Someone already took that.", 409);
        enemy.loot = enemy.loot.filter((i) => i !== item);
        out.item = item;
      }
    }
    save(e);
    const entry =
      a.kind === "init"
        ? { action: "Set initiative", detail: `${ch.name}: ${a.init}` }
        : a.kind === "mark"
          ? { action: "Revealed weaknesses", detail: `${ch.name} on ${enemyName(a.enemyId)}` }
          : a.kind === "unmark"
            ? { action: "Stopped revealing", detail: ch.name }
            : { action: "Looted", detail: `${ch.name} took ${out.item?.name ?? `${out.gold} gold`} from ${enemyName(a.enemyId)}` };
    audit(u, { ...entry, target: e.name, campaignId: camp.id });
    return Response.json({ ok: true, ...out, view: playerView(e, mine(u, camp)) });
  }

  return {
    async route(req: Request, path: string, u: User): Promise<Response | null> {
      const list = path.match(/^\/api\/campaigns\/([^/]+)\/encounters$/);
      if (list && req.method === "GET") {
        const camp = look.campaign(decodeURIComponent(list[1]!));
        if (!camp || !inCampaign(u, camp, look.characters())) return err("You are not in this campaign.", 403);
        const all = byCampaign.all(camp.id).map((r) => JSON.parse(r.body) as Encounter);
        if (isDm(u, camp)) return Response.json({ dm: true, encounters: all });
        const chars = mine(u, camp);
        return Response.json({ dm: false, encounters: all.filter((e) => e.state === "open").map((e) => playerView(e, chars)) });
      }
      const one = path.match(/^\/api\/encounters\/([^/]+)(\/act)?$/);
      if (!one) return null;
      const id = decodeURIComponent(one[1]!);
      const cur = load(id);
      if (one[2]) {
        if (req.method !== "POST") return null;
        if (!cur) return err("No such encounter.", 404);
        const camp = look.campaign(cur.campaignId);
        if (!camp || !inCampaign(u, camp, look.characters())) return err("You are not in this campaign.", 403);
        return act(u, cur, camp, (await req.json()) as Act);
      }
      if (req.method === "PUT") {
        const text = await req.text();
        if (text.length > MAX_BYTES) return err("This encounter is too big.", 413);
        const next = JSON.parse(text) as Encounter;
        const camp = look.campaign(cur?.campaignId ?? next.campaignId);
        if (!camp || !isDm(u, camp)) return err("Only the DM can change encounters.", 403);
        const badOrder = next.order !== undefined && (!Array.isArray(next.order) || !next.order.every((s) => validInit(s?.init)));
        if (next.id !== id || !Array.isArray(next.enemies) || !["draft", "open", "done"].includes(next.state) || badOrder) {
          return err("This is not an encounter.", 400);
        }
        if (cur && cur.updatedAt !== next.updatedAt) return Response.json(cur, { status: 409 });
        const saved: Encounter = { ...next, campaignId: camp.id, marks: cur?.marks ?? [] };
        save(saved);
        audit(u, { ...encounterChange(cur, saved), target: saved.name, campaignId: camp.id });
        return Response.json(saved);
      }
      if (req.method === "DELETE") {
        if (!cur) return Response.json({ ok: true });
        const camp = look.campaign(cur.campaignId);
        if (!camp || !isDm(u, camp)) return err("Only the DM can delete encounters.", 403);
        remove.run(id);
        look.changed(cur.campaignId);
        audit(u, { action: "Deleted encounter", target: cur.name, campaignId: cur.campaignId });
        return Response.json({ ok: true });
      }
      return null;
    },
  };
}

const STATE_ACTION = { draft: "Reset encounter", open: "Started encounter", done: "Ended encounter" } as const;

export function encounterChange(before: Encounter | null, after: Encounter): { action: string; detail?: string } {
  if (!before) return { action: "Created encounter" };
  if (before.state !== after.state)
    return { action: before.state === "done" && after.state === "open" ? "Ran encounter again" : STATE_ACTION[after.state] };
  const was = new Map(before.enemies.map((x) => [x.id, x]));
  const now = new Map(after.enemies.map((x) => [x.id, x]));
  const parts: string[] = [];
  const added = after.enemies.filter((x) => !was.has(x.id)).map((x) => x.name);
  const removed = before.enemies.filter((x) => !now.has(x.id)).map((x) => x.name);
  if (added.length) parts.push(`Added ${added.join(", ")}`);
  if (removed.length) parts.push(`Removed ${removed.join(", ")}`);
  for (const x of after.enemies) {
    const old = was.get(x.id);
    if (!old) continue;
    if (old.hp !== x.hp) parts.push(`${x.name}: ${old.hp} to ${x.hp} hit points`);
    const gained = x.conditions.filter((c) => !old.conditions.includes(c));
    const lost = old.conditions.filter((c) => !x.conditions.includes(c));
    if (gained.length) parts.push(`${x.name} is ${gained.join(", ")}`);
    if (lost.length) parts.push(`${x.name} is no longer ${lost.join(", ")}`);
    if (!!old.hidden !== !!x.hidden) parts.push(`${x.name} is ${x.hidden ? "hidden" : "shown"}`);
    if (!!old.ally !== !!x.ally) parts.push(`${x.name} is ${x.ally ? "an ally" : "an enemy"}`);
  }
  if (before.turn !== after.turn) {
    const slot = after.order?.find((o) => o.id === after.turn);
    const name = after.enemies.find((x) => x.id === after.turn)?.name ?? slot?.name;
    parts.push(name ? `Turn: ${name}` : "Turn cleared");
  }
  if (JSON.stringify(before.order ?? []) !== JSON.stringify(after.order ?? [])) parts.push("Changed initiative");
  if (before.name !== after.name) parts.push(`Renamed from ${before.name}`);
  return parts.length ? { action: "Changed encounter", detail: parts.join(". ") } : { action: "Edited encounter" };
}
