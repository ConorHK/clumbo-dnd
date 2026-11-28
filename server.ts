const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8123);

Bun.serve({
  hostname: host,
  port,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const file = Bun.file(`public${path === "/" ? "/index.html" : path}`);
    return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
  },
});

console.log(`listening on http://${host}:${port}`);
