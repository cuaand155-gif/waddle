// Builds Waddle's React screens ("islands") into build/react/. The rest of the
// app is plain JavaScript served as is, with no build step. Each island mounts
// into an element of index.html and reads the same state as app.js through
// /lib/store.js, which (like every /lib module) stays outside the bundle so the
// browser loads one shared copy.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  publicDir: false,
  build: {
    outDir: "build/react",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      input: fileURLToPath(new URL("./src/islands.tsx", import.meta.url)),
      external: (id) => id.startsWith("/lib/"),
      output: {
        // Fixed names: index.html and the service worker refer to them directly.
        entryFileNames: "islands.js",
        chunkFileNames: "islands-[name].js",
        assetFileNames: "islands[extname]",
      },
    },
  },
});
