import type { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import * as oidc from "openid-client";
import type { User } from "../model/perm";

const COOKIE = "clumbo_session";
const YEAR = 60 * 60 * 24 * 365;

export interface AuthConfig {
  publicUrl?: string;
  issuer?: string;
  clientId?: string;
  clientSecret?: string;
  dev: boolean;
}

export function authConfigFromEnv(): AuthConfig {
  const secretFile = process.env.OIDC_CLIENT_SECRET_FILE;
  return {
    publicUrl: process.env.PUBLIC_URL?.replace(/\/$/, ""),
    issuer: process.env.OIDC_ISSUER,
    clientId: process.env.OIDC_CLIENT_ID,
    clientSecret: secretFile ? readFileSync(secretFile, "utf8").trim() : process.env.OIDC_CLIENT_SECRET,
    dev: process.env.AUTH_DEV === "1",
  };
}

const token = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");

export function createAuth(db: Database, cfg: AuthConfig) {
  db.exec(`
    create table if not exists users (
      id text primary key,
      subject text unique not null,
      name text not null,
      email text,
      admin integer not null default 0,
      created integer not null
    );
    create table if not exists sessions (token text primary key, user_id text not null, created integer not null);
    create table if not exists logins (state text primary key, verifier text not null, return_to text not null, created integer not null);
  `);
  if (!db.query<{ name: string }, []>("pragma table_info(users)").all().some((c) => c.name === "welcomed")) {
    db.exec("alter table users add column welcomed integer not null default 0");
  }

  const mode = cfg.issuer && cfg.clientId ? "oidc" : cfg.dev ? "dev" : "none";
  let discovered: Promise<oidc.Configuration> | null = null;
  const config = () => {
    discovered ??= oidc.discovery(new URL(cfg.issuer!), cfg.clientId!, cfg.clientSecret, undefined, {
      execute: cfg.issuer!.startsWith("http://") ? [oidc.allowInsecureRequests] : [],
    });
    return discovered;
  };

  const userBySession = db.query<{ id: string; name: string; admin: number; welcomed: number }, [string]>(
    "select users.id, users.name, users.admin, users.welcomed from sessions join users on users.id = sessions.user_id where sessions.token = ?",
  );
  const userBySubject = db.query<{ id: string }, [string]>("select id from users where subject = ?");
  const countUsers = db.query<{ n: number }, []>("select count(*) as n from users");
  const insertUser = db.query(
    "insert into users (id, subject, name, email, admin, created) values ($id, $subject, $name, $email, $admin, $created)",
  );
  const updateEmail = db.query("update users set email = $email where id = $id");
  const adminList = db.query<{ id: string; name: string; email: string | null; admin: number; created: number }, []>(
    "select id, name, email, admin, created from users order by created",
  );
  const setName = db.query("update users set name = $name where id = $id");
  const setWelcomed = db.query("update users set welcomed = 1 where id = ?");
  const setAdmin = db.query("update users set admin = $admin where id = $id");
  const countAdmins = db.query<{ n: number }, []>("select count(*) as n from users where admin = 1");
  const insertSession = db.query("insert into sessions (token, user_id, created) values ($token, $userId, $created)");
  const deleteSession = db.query("delete from sessions where token = ?");
  const insertLogin = db.query("insert into logins (state, verifier, return_to, created) values ($state, $verifier, $returnTo, $created)");
  const takeLogin = db.query<{ verifier: string; return_to: string; created: number }, [string]>(
    "delete from logins where state = ? returning verifier, return_to, created",
  );
  const listUsers = db.query<{ id: string; name: string }, []>("select id, name from users order by name");

  const origin = (req: Request) => cfg.publicUrl ?? new URL(req.url).origin;
  const secure = (req: Request) => origin(req).startsWith("https://");

  function cookieOf(req: Request) {
    const raw = req.headers.get("cookie") ?? "";
    return raw.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  }

  function userOf(req: Request): User | null {
    const t = cookieOf(req);
    const row = t ? userBySession.get(t) : null;
    return row ? { id: row.id, name: row.name, admin: !!row.admin, welcomed: !!row.welcomed } : null;
  }

  // The first account on a fresh server becomes the admin.
  function upsertUser(subject: string, name: string, email?: string) {
    const found = userBySubject.get(subject);
    if (found) {
      // Keep the display name an admin may have set; only the email follows the provider.
      updateEmail.run({ id: found.id, email: email ?? null });
      return found.id;
    }
    const id = token().slice(0, 22);
    insertUser.run({ id, subject, name, email: email ?? null, admin: countUsers.get()!.n === 0 ? 1 : 0, created: Date.now() });
    return id;
  }

  function startSession(req: Request, userId: string, location: string) {
    const t = token();
    insertSession.run({ token: t, userId, created: Date.now() });
    const cookie = `${COOKIE}=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}${secure(req) ? "; Secure" : ""}`;
    return new Response(null, { status: 302, headers: { location, "set-cookie": cookie } });
  }

  const safeReturn = (r: string | null) => (r && r.startsWith("/") && !r.startsWith("//") ? r : "/");

  async function route(req: Request, path: string): Promise<Response | null> {
    try {
      return await handle(req, path);
    } catch (e) {
      // Retry provider discovery on the next attempt instead of caching a failure.
      discovered = null;
      console.error("sign-in failed", e);
      return new Response("Sign-in failed. Try again, or ask the server admin to check the sign-in settings.", { status: 502 });
    }
  }

  async function handle(req: Request, path: string): Promise<Response | null> {
    const url = new URL(req.url);
    if (path === "/api/auth/me") {
      const user = userOf(req);
      return Response.json({ user, mode }, { status: user ? 200 : 401 });
    }
    if (path === "/api/auth/login" && mode === "oidc") {
      const cfgd = await config();
      const verifier = oidc.randomPKCECodeVerifier();
      const state = oidc.randomState();
      insertLogin.run({ state, verifier, returnTo: safeReturn(url.searchParams.get("return")), created: Date.now() });
      const target = oidc.buildAuthorizationUrl(cfgd, {
        redirect_uri: `${origin(req)}/api/auth/callback`,
        scope: "openid profile email",
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
        state,
      });
      return Response.redirect(target.href, 302);
    }
    if (path === "/api/auth/callback" && mode === "oidc") {
      const state = url.searchParams.get("state") ?? "";
      const login = takeLogin.get(state);
      if (!login || Date.now() - login.created > 10 * 60_000) {
        return new Response("Sign-in expired. Go back and try again.", { status: 400 });
      }
      const cfgd = await config();
      const callback = new URL(`${origin(req)}${url.pathname}${url.search}`);
      const tokens = await oidc.authorizationCodeGrant(cfgd, callback, { pkceCodeVerifier: login.verifier, expectedState: state });
      const claims = tokens.claims()!;
      // Never default to the full email: display names are visible to every player.
      const name = String(claims.name ?? claims.preferred_username ?? String(claims.email ?? "Player").split("@")[0]);
      const userId = upsertUser(`${cfg.issuer}|${claims.sub}`, name, claims.email as string | undefined);
      return startSession(req, userId, `${origin(req)}${login.return_to}`);
    }
    if (path === "/api/auth/dev" && mode === "dev" && req.method === "POST") {
      const form = await req.formData();
      const name = String(form.get("name") ?? "").trim().slice(0, 40);
      if (!name) return new Response("Enter a name.", { status: 400 });
      const userId = upsertUser(`dev|${name.toLowerCase()}`, name);
      return startSession(req, userId, `${origin(req)}${safeReturn(String(form.get("return") ?? "/"))}`);
    }
    if (path === "/api/auth/welcomed" && req.method === "POST") {
      const user = userOf(req);
      if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
      setWelcomed.run(user.id);
      return Response.json({ ok: true });
    }
    if (path === "/api/auth/logout" && req.method === "POST") {
      const t = cookieOf(req);
      if (t) deleteSession.run(t);
      return new Response(null, {
        status: 204,
        headers: { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` },
      });
    }
    if (path === "/api/users") {
      if (!userOf(req)) return Response.json({ error: "Sign in first." }, { status: 401 });
      return Response.json(listUsers.all());
    }
    if (path === "/api/admin/users") {
      const me = userOf(req);
      if (!me?.admin) return Response.json({ error: "Admins only." }, { status: 403 });
      if (req.method === "GET") return Response.json(adminList.all().map((u) => ({ ...u, admin: !!u.admin })));
      if (req.method === "POST") {
        const body = (await req.json()) as { id: string; name?: string; admin?: boolean };
        const name = body.name?.trim().slice(0, 40);
        if (name) setName.run({ id: body.id, name });
        if (body.admin !== undefined) {
          if (!body.admin && countAdmins.get()!.n <= 1 && adminList.all().find((u) => u.id === body.id)?.admin) {
            return Response.json({ error: "Keep at least one admin." }, { status: 409 });
          }
          setAdmin.run({ id: body.id, admin: body.admin ? 1 : 0 });
        }
        return Response.json({ ok: true });
      }
    }
    return null;
  }

  return { mode, userOf, route };
}
