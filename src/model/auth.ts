import { useSyncExternalStore } from "react";
import { getMeta, setMeta } from "./db";
import type { User } from "./perm";

export type AuthMode = "oidc" | "dev" | "none";

export interface AuthState {
  status: "loading" | "signedIn" | "signedOut" | "unreachable";
  user: User | null;
  mode: AuthMode;
}

let state: AuthState = { status: "loading", user: null, mode: "oidc" };
const listeners = new Set<() => void>();

function set(next: Partial<AuthState>) {
  state = { ...state, ...next };
  listeners.forEach((f) => f());
}

export const authStore = {
  get: () => state,
  subscribe: (f: () => void) => {
    listeners.add(f);
    return () => listeners.delete(f);
  },
};

export const useAuth = () => useSyncExternalStore(authStore.subscribe, authStore.get);

export async function loadAuth() {
  try {
    const res = await fetch("/api/auth/me");
    const body = (await res.json()) as { user: User | null; mode: AuthMode };
    if (res.ok && body.user) {
      await setMeta("user", body.user);
      set({ status: "signedIn", user: body.user, mode: body.mode });
    } else {
      await setMeta("user", null);
      set({ status: "signedOut", user: null, mode: body.mode });
    }
  } catch {
    // Offline: keep working as the last signed-in user.
    const cached = await getMeta<User | null>("user", null);
    set(cached ? { status: "signedIn", user: cached } : { status: "unreachable", user: null });
  }
}

export function markSignedOut() {
  if (state.status === "signedIn") set({ status: "signedOut", user: null });
}

export const signInUrl = () => `/api/auth/login?return=${encodeURIComponent(`/${location.hash}`)}`;

export async function signOut() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  await setMeta("user", null);
  set({ status: "signedOut", user: null });
}

export async function markWelcomed() {
  if (!state.user) return;
  const user = { ...state.user, welcomed: true };
  set({ user });
  await setMeta("user", user);
  await fetch("/api/auth/welcomed", { method: "POST" }).catch(() => {});
}
