import type { Database } from "bun:sqlite";
import type { User } from "../model/perm";
import type { AuditRow } from "../model/audit";
import { err } from "./http";

const KEEP_MS = 180 * 86_400_000;
const PAGE = 200;

export interface AuditEntry {
  action: string;
  target: string;
  detail?: string;
  campaignId?: string | null;
}

export type Audit = (u: User, e: AuditEntry) => void;

export function auditStore(db: Database, now = () => Date.now()) {
  db.exec(`
    create table if not exists audit (
      id integer primary key autoincrement,
      ts integer not null,
      user_id text not null,
      user_name text not null,
      campaign_id text,
      action text not null,
      target text not null,
      detail text not null default ''
    );
    create index if not exists audit_ts on audit(ts);
    create index if not exists audit_campaign on audit(campaign_id, ts);
  `);
  const put = db.query(
    "insert into audit (ts, user_id, user_name, campaign_id, action, target, detail) values ($ts, $uid, $uname, $cid, $action, $target, $detail)",
  );
  const prune = db.query("delete from audit where ts < ?");
  const page = db.query<AuditRow, { $before: number; $campaign: string | null; $user: string | null; $limit: number }>(
    `select id, ts, user_id as userId, user_name as userName, campaign_id as campaignId, action, target, detail from audit
     where id < $before and ($campaign is null or campaign_id = $campaign) and ($user is null or user_id = $user)
     order by id desc limit $limit`,
  );

  const log: Audit = (u, e) => {
    put.run({
      ts: now(),
      uid: u.id,
      uname: u.name,
      cid: e.campaignId ?? null,
      action: e.action,
      target: e.target.slice(0, 200),
      detail: (e.detail ?? "").slice(0, 500),
    });
  };
  const sweep = () => prune.run(now() - KEEP_MS);
  sweep();
  const timer = setInterval(sweep, 3_600_000);
  timer.unref?.();

  return {
    log,
    sweep,
    route(req: Request, path: string, u: User): Response | null {
      if (path !== "/api/admin/audit" || req.method !== "GET") return null;
      if (!u.admin) return err("Only admins can see activity.", 403);
      const q = new URL(req.url).searchParams;
      const rows = page.all({
        $before: Number(q.get("before")) || Number.MAX_SAFE_INTEGER,
        $campaign: q.get("campaign") || null,
        $user: q.get("user") || null,
        $limit: PAGE,
      });
      return Response.json(rows);
    },
  };
}
