import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: process.env.HOST ?? "127.0.0.1",
    port: Number(process.env.PORT ?? 8123),
    strictPort: true,
    // Keep the browser's Host so sign-in redirects come back to this page, not the API port.
    proxy: { "/api": { target: `http://127.0.0.1:${process.env.API_PORT ?? 8124}`, changeOrigin: false } },
  },
});
