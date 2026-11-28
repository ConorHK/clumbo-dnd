import { useState } from "react";
import { loadAuth, signInUrl, useAuth } from "../model/auth";
import { Btn, Card } from "./kit";

export function SignIn() {
  const auth = useAuth();
  const [name, setName] = useState("");
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="text-xl font-semibold tracking-tight">Clumbo DnD</h1>
      <Card>
        <div className="flex flex-col gap-3 p-4">
          {auth.status === "unreachable" ? (
            <>
              <p className="text-[13px] text-muted">Can't reach the server. Check your connection.</p>
              <Btn onClick={() => loadAuth()}>Try again</Btn>
            </>
          ) : auth.mode === "oidc" ? (
            <>
              <p className="text-[13px] text-muted">Sign in to open your characters.</p>
              <a
                href={signInUrl()}
                className="inline-flex h-9 items-center justify-center rounded-md bg-accent px-4 text-[14px] font-medium text-white hover:brightness-110"
              >
                Sign in
              </a>
            </>
          ) : auth.mode === "dev" ? (
            <form method="post" action="/api/auth/dev" className="flex flex-col gap-3">
              <p className="text-[13px] text-muted">Test sign-in. Enter your name.</p>
              <input type="hidden" name="return" value={`/${location.hash}`} />
              <input
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="username"
                className="h-9 rounded-md border border-line bg-bg px-3 outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={!name.trim()}
                className="h-9 rounded-md bg-accent px-4 text-[14px] font-medium text-white hover:brightness-110 disabled:opacity-40"
              >
                Sign in
              </button>
            </form>
          ) : (
            <p className="text-[13px] text-muted">Sign-in is not set up on this server yet. Ask the person who runs it.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
