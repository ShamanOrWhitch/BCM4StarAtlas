import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readdirSync, rmSync } from "node:fs";

const root = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  root,
  publicDir: false,
  plugins: [
    react(),
    tailwindcss(),
    {
      // Only the old programs go: the pictures (portraits, crew, textures) lie in the same folder.
      name: "old-parts",
      writeBundle(options, bundle) {
        const dir = options.dir;
        if (dir) for (const name of readdirSync(dir)) if (name.endsWith(".js") && !(name in bundle)) rmSync(`${dir}/${name}`);
      },
    },
  ],
  resolve: {
    alias: [
      { find: "@/lib/desk", replacement: fileURLToPath(new URL("../../src/lib/desk-browser.ts", import.meta.url)) },
      { find: "@", replacement: fileURLToPath(new URL("../../src", import.meta.url)) },
    ],
  },
  base: "./",
  build: {
    outDir: fileURLToPath(new URL("./app", import.meta.url)),
    emptyOutDir: false,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: fileURLToPath(new URL("../../src/wp/entry.ts", import.meta.url)),
      output: {
        format: "es",
        entryFileNames: "app.js",
        // Vite's own helper would lie in app.js, and the parts would ask for app.js without its version: out of the cache came the desk of yesterday.
        codeSplitting: { groups: [{ name: "boot", test: /preload-helper/ }] },
        chunkFileNames: "[name]-[hash].js",
        assetFileNames: "app.[ext]",
      },
    },
  },
});
