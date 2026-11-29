import type { Database } from "bun:sqlite";
import type { Campaign, Character, Item } from "../model/types";
import { inCampaign, isDm, type User } from "../model/perm";
import { playerView, revealerOf, type Encounter } from "../model/encounter";

export type Act =
  | { kind: "mark"; charId: string; enemyId: string }
  | { kind: "unmark"; charId: string }
  | { kind: "loot"; charId: string; enemyId: string; itemId?: string; gold?: boolean };

interface Lookup {
  campaign: (id: string) => Campaign | null;
  character: (id: string) => Character | null;
  characters: () => Character[];
  changed: (campaignId: string) => void;
}

const MAX_BYTES = 2_000_000;

const err = (error: string, status: number) => Response.json({ error }, { status });

// Encounters live outside the sync log so players only ever receive the redacted view.
export function encounterStore(db: Database, look: Lookup) {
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
    look.characters().filter((c) => c.owner === u.id && camp.members.includes(c.id)).map((c) => c.id);

  async function act(u: User, e: Encounter, camp: Campaign, a: Act) {
    if (e.state !== "open") return err("This encounter is not running.", 409);
    const ch = look.character(a.charId);
    if (!ch || !camp.members.includes(ch.id) || (ch.owner !== u.id && !isDm(u, camp))) {
      return err("Pick one of your characters in this campaign.", 403);
    }
    const out: { item?: Item; gold?: number } = {};
    if (a.kind === "unmark") e.marks = e.marks.filter((m) => m.charId !== ch.id);
    else if (a.kind === "mark") {
      const r = revealerOf(ch);
      const enemy = e.enemies.find((x) => x.id === a.enemyId && !x.hidden);
      if (!r) return err(`${ch.name} has no feature that reveals this.`, 403);
      if (!enemy) return err("That enemy is gone.", 404);
      e.marks = [...e.marks.filter((m) => m.charId !== ch.id), { charId: ch.id, enemyId: enemy.id, feature: r.feature }];
    } else {
      const enemy = e.enemies.find((x) => x.id === a.enemyId && !x.hidden);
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
        if (next.id !== id || !Array.isArray(next.enemies) || !["draft", "open", "done"].includes(next.state)) {
          return err("This is not an encounter.", 400);
        }
        // A player act since the DM's copy was read makes the client redo its change on the newer copy.
        if (cur && cur.updatedAt !== next.updatedAt) return Response.json(cur, { status: 409 });
        const saved: Encounter = { ...next, campaignId: camp.id, marks: cur?.marks ?? [] };
        save(saved);
        return Response.json(saved);
      }
      if (req.method === "DELETE") {
        if (!cur) return Response.json({ ok: true });
        const camp = look.campaign(cur.campaignId);
        if (!camp || !isDm(u, camp)) return err("Only the DM can delete encounters.", 403);
        remove.run(id);
        look.changed(cur.campaignId);
        return Response.json({ ok: true });
      }
      return null;
    },
  };
}
