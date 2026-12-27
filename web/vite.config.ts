import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** The game's own story is private, so the public repository falls back to a short sample. */
const choose = (story: string, sample: string) => {
  const [own, spare] = [story, sample].map((path) => fileURLToPath(new URL(path, import.meta.url)));
  return own && existsSync(own) ? own : (spare as string);
};

const api = { "/api": process.env.API_URL ?? "http://127.0.0.1:8000" };

export default defineConfig({
  resolve: {
    alias: {
      "@story": choose("src/story", "src/story.sample"),
      "@scenes": choose("../server/src/persuadle/story", "../server/src/persuadle/story_sample"),
    },
  },
  plugins: [react(), tailwindcss()],
  server: { proxy: api, fs: { allow: [".."] } },
  preview: { proxy: api },
  worker: { format: "es" },
});
