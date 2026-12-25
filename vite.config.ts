/// <reference types="vitest/config" />
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { lumenStudioPlugin } from "./server/lumenPlugin.ts";

export default defineConfig(({ mode }) => {
  const isShowcase = mode === "showcase" || process.env.VITE_SHOWCASE_MODE === "true";
  const base = isShowcase ? process.env.VITE_PAGES_BASE || "/lumen-studio/" : "/";

  return {
    base,
    // Credentials are read server-side from .env.local on every API request.
    // Disable Vite's env file watcher so saving/clearing keys in Studio Settings
    // never restarts the dev server or reloads the page back to the home view.
    envDir: false,
    plugins: [react(), tailwindcss(), lumenStudioPlugin({ showcaseMode: isShowcase })],
    resolve: {
      alias: {
        "@": path.resolve(process.cwd(), "src"),
      },
    },
    define: {
      __SHOWCASE_MODE__: JSON.stringify(isShowcase),
    },
    build: {
      rollupOptions: {
        output: {
          // Split heavy vendors so no single chunk crosses the 500 kB warning
          // threshold and studio-only code stays out of the showcase entry.
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;
            if (
              id.includes("/node_modules/react/") ||
              id.includes("/node_modules/react-dom/") ||
              id.includes("/node_modules/scheduler/")
            ) {
              return "vendor-react";
            }
            if (
              id.includes("/node_modules/motion/") ||
              id.includes("/node_modules/motion-dom/") ||
              id.includes("/node_modules/motion-utils/") ||
              id.includes("/node_modules/framer-motion/")
            ) {
              return "vendor-motion";
            }
            if (id.includes("/@radix-ui/")) return "vendor-radix";
            if (id.includes("/@tanstack/")) return "vendor-query";
            if (id.includes("/lenis/")) return "vendor-lenis";
            if (id.includes("/lucide-react/")) return "vendor-icons";
            if (id.includes("/jszip/")) return "vendor-zip";
            return "vendor-misc";
          },
        },
      },
    },
    server: {
      port: 5173,
      // Local-only by default: the dev API has no auth and serves local media.
      // Set LUMEN_HOST=true to explicitly expose on the LAN.
      host: process.env.LUMEN_HOST === "true" ? true : "127.0.0.1",
      watch: {
        ignored: ["**/.env", "**/.env.*"],
      },
    },
    preview: {
      host: process.env.LUMEN_HOST === "true" ? true : "127.0.0.1",
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
    },
  };
});
