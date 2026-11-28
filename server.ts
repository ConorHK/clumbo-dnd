const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8123);

Bun.serve({
  hostname: host,
  port,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const file = Bun.file(`dist${path}`);
    // Unknown paths get the SPA shell so client routes still load.
    return new Response((await file.exists()) && path !== "/" ? file : Bun.file("dist/index.html"));
  },
});

console.log(`listening on http://${host}:${port}`);
