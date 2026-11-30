import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { createAuth } from "./auth";

const auth = createAuth(new Database(":memory:"), { dev: true });
const at = (path: string, init?: RequestInit) => auth.route(new Request(`http://x${path}`, init), path);

test("the welcome tour shows until the player finishes it", async () => {
  const form = new FormData();
  form.set("name", "Pat");
  const login = await at("/api/auth/dev", { method: "POST", body: form });
  const cookie = login!.headers.get("set-cookie")!.split(";")[0]!;
  const me = async () => ((await (await at("/api/auth/me", { headers: { cookie } }))!.json()) as { user: { welcomed: boolean } }).user;
  expect((await me()).welcomed).toBe(false);
  expect((await at("/api/auth/welcomed", { method: "POST" }))!.status).toBe(401);
  expect((await at("/api/auth/welcomed", { method: "POST", headers: { cookie } }))!.status).toBe(200);
  expect((await me()).welcomed).toBe(true);
});
