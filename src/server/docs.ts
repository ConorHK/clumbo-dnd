import type { Database } from "bun:sqlite";
import type { Campaign, Character, LibraryItem, SyncRequest, SyncResponse } from "../model/types";
import { canEditCharacter, canEditLibrary, canEditParty, canSetOwner, isDm, joinedMembers, visibleTo, type User } from "../model/perm";

type Row = { body: string };
type Rejected = NonNullable<SyncResponse["rejected"]>;

const parse = <T>(row: Row | null) => (row ? (JSON.parse(row.body) as T) : null);
const parseAll = <T>(rows: Row[]) => rows.map((r) => JSON.parse(r.body) as T);

export function docStore(db: Database, changed: (cursor: number) => void) {
  db.exec(`
    create table if not exists characters (id text primary key, body text not null, seq integer not null);
    create table if not exists library (id text primary key, body text not null, seq integer not null);
    create table if not exists campaigns (id text primary key, body text not null, seq integer not null);
    create table if not exists events (
      id text primary key,
      char_id text not null,
      ts integer not null,
      ev text not null,
      deleted integer not null default 0,
      seq integer not null
    );
    create index if not exists events_seq on events(seq);
    create table if not exists meta (k text primary key, v integer not null);
    insert or ignore into meta values ('seq', 0);
  `);

  const bump = db.query<{ v: number }, []>("update meta set v = v + 1 where k = 'seq' returning v");
  const head = db.query<{ v: number }, []>("select v from meta where k = 'seq'");
  const nextSeq = () => bump.get()!.v;

  const putChar = db.query(
    `insert into characters (id, body, seq) values ($id, $body, $seq)
     on conflict(id) do update set body = excluded.body, seq = excluded.seq
     where coalesce(json_extract(excluded.body, '$.rev'), 0) > coalesce(json_extract(characters.body, '$.rev'), 0)`,
  );
  const putEvent = db.query(`
    insert into events (id, char_id, ts, ev, deleted, seq) values ($id, $charId, $ts, $ev, $deleted, $seq)
    on conflict(id) do update set deleted = excluded.deleted, seq = excluded.seq
    where events.deleted < excluded.deleted
  `);
  const newestWins = (table: "library" | "campaigns") =>
    db.query(
      `insert into ${table} (id, body, seq) values ($id, $body, $seq)
       on conflict(id) do update set body = excluded.body, seq = excluded.seq
       where json_extract(excluded.body, '$.updatedAt') > json_extract(${table}.body, '$.updatedAt')`,
    );
  const putLibrary = newestWins("library");
  const putCampaign = newestWins("campaigns");

  const since = (table: "characters" | "library" | "campaigns") => db.query<Row, [number]>(`select body from ${table} where seq > ?`);
  const charsSince = since("characters");
  const librarySince = since("library");
  const campaignsSince = since("campaigns");
  const eventsSince = db.query<{ id: string; charId: string; ts: number; ev: string; deleted: 0 | 1 }, [number]>(
    "select id, char_id as charId, ts, ev, deleted from events where seq > ? order by seq",
  );

  const getChar = db.query<Row, [string]>("select body from characters where id = ?");
  const getCampaign = db.query<Row, [string]>("select body from campaigns where id = ?");
  const getLibrary = db.query<Row, [string]>("select body from library where id = ?");
  const allCampaigns = db.query<Row, []>("select body from campaigns");
  const allChars = db.query<Row, []>("select body from characters");

  const character = (id: string) => parse<Character>(getChar.get(id));
  const campaign = (id: string) => parse<Campaign>(getCampaign.get(id));
  const libraryItem = (id: string) => parse<LibraryItem>(getLibrary.get(id));
  const characters = () => parseAll<Character>(allChars.all());
  const campaigns = () => parseAll<Campaign>(allCampaigns.all());

  function writeLibrary(u: User, items: LibraryItem[], camps: Campaign[], deny: (id: string) => void) {
    let n = 0;
    for (const l of items) {
      const cur = libraryItem(l.id);
      if (!canEditLibrary(u, l, camps) || (cur && !canEditLibrary(u, cur, camps))) deny(l.id);
      else n += putLibrary.run({ id: l.id, body: JSON.stringify(l), seq: nextSeq() }).changes;
    }
    return n;
  }

  function characterToSave(u: User, c: Character, camps: Campaign[]): Character | null {
    const cur = character(c.id);
    if (!cur) return u.admin || c.owner === u.id ? c : null;
    const { owner, ...unowned } = c;
    const body: Character = owner === undefined ? { ...c, owner: cur.owner } : owner === "" ? unowned : c;
    const ownerOk = body.owner === cur.owner || canSetOwner(u, cur, camps);
    const deleteOk = !!body.deleted === !!cur.deleted || u.admin;
    return canEditCharacter(u, cur, camps) && ownerOk && deleteOk ? body : null;
  }

  function writeCharacters(u: User, chars: Character[], camps: Campaign[], deny: (id: string) => void) {
    let n = 0;
    for (const c of chars) {
      const body = characterToSave(u, c, camps);
      if (!body) deny(c.id);
      else n += putChar.run({ id: c.id, body: JSON.stringify(body), seq: nextSeq() }).changes;
    }
    return n;
  }

  function campaignToSave(u: User, c: Campaign): Campaign | null {
    const cur = campaign(c.id);
    const keepEffects = (body: Campaign) => (u.admin ? body : { ...body, effects: cur?.effects, soundAt: cur?.soundAt });
    if (!cur) return u.admin || (c.dm === u.id && !c.deleted) ? keepEffects(c) : null;
    if (isDm(u, cur) && (u.admin || (c.dm === cur.dm && !c.deleted && !cur.deleted))) return keepEffects(c);
    const members = joinedMembers(u, cur, c, (id) => character(id)?.owner);
    return members ? { ...cur, members, updatedAt: Math.max(c.updatedAt, cur.updatedAt + 1) } : null;
  }

  function writeCampaigns(u: User, camps: Campaign[], deny: (id: string) => void) {
    let n = 0;
    for (const c of camps) {
      const body = campaignToSave(u, c);
      if (!body) deny(c.id);
      else n += putCampaign.run({ id: c.id, body: JSON.stringify(body), seq: nextSeq() }).changes;
    }
    return n;
  }

  function canLog(u: User, ownerId: string, camps: Campaign[]) {
    const camp = campaign(ownerId);
    if (camp) {
      const members = camp.members.map(character).filter((m): m is Character => !!m);
      return canEditParty(u, camp, members);
    }
    const ch = character(ownerId);
    return !!ch && canEditCharacter(u, ch, camps);
  }

  function writeEvents(u: User, events: SyncRequest["events"], camps: Campaign[], deny: (id: string) => void) {
    let n = 0;
    for (const e of events) {
      if (!canLog(u, e.charId, camps)) deny(e.id);
      else {
        n += putEvent.run({
          id: e.id,
          charId: e.charId,
          ts: e.ts,
          ev: JSON.stringify(e.ev),
          deleted: e.deleted ? 1 : 0,
          seq: nextSeq(),
        }).changes;
      }
    }
    return n;
  }

  const write = db.transaction((u: User, req: SyncRequest, rejected: Rejected) => {
    const denyDoc = (id: string) => rejected.docs.push(id);
    const before = campaigns();
    let n = writeLibrary(u, req.library ?? [], before, denyDoc);
    n += writeCharacters(u, req.characters ?? [], before, denyDoc);
    n += writeCampaigns(u, req.campaigns ?? [], denyDoc);
    n += writeEvents(u, req.events ?? [], campaigns(), (id) => rejected.events.push(id));
    return n;
  });

  function sync(u: User, req: SyncRequest): SyncResponse {
    const rejected: Rejected = { events: [], docs: [] };
    const written = write(u, req, rejected);
    const vis = visibleTo(u, campaigns(), characters());
    const scope = Bun.hash(`${[...vis.campaigns].sort().join()}|${[...vis.characters].sort().join()}`).toString(36);
    const reset = req.scope !== scope;
    const from = reset ? 0 : (req.cursor ?? 0);
    const seesLog = (id: string) => vis.characters.has(id) || vis.campaigns.has(id);
    const seesLib = (l: LibraryItem) => !l.campaignId || vis.campaigns.has(l.campaignId);
    const out: SyncResponse = {
      cursor: head.get()!.v,
      scope,
      reset,
      characters: parseAll<Character>(charsSince.all(from)).filter((c) => vis.characters.has(c.id)),
      library: parseAll<LibraryItem>(librarySince.all(from)).filter(seesLib),
      campaigns: parseAll<Campaign>(campaignsSince.all(from)).filter((c) => vis.campaigns.has(c.id)),
      events: eventsSince
        .all(from)
        .filter((r) => seesLog(r.charId))
        .map((r) => ({ ...r, ev: JSON.parse(r.ev) })),
      rejected,
    };
    for (const id of rejected.docs) {
      const ch = character(id);
      const camp = campaign(id);
      const lib = libraryItem(id);
      if (ch && vis.characters.has(id)) out.characters.push(ch);
      if (camp && vis.campaigns.has(id)) out.campaigns.push(camp);
      if (lib && seesLib(lib)) out.library.push(lib);
    }
    if (written) changed(out.cursor);
    return out;
  }

  return { character, campaign, characters, campaigns, sync };
}
