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
    plugins: [react(), tailwindcss(), lumenStudioPlugin({ showcaseMode: isShowcase })],
    resolve: {
      alias: {
        "@": path.resolve(process.cwd(), "src"),
      },
    },
    define: {
      __SHOWCASE_MODE__: JSON.stringify(isShowcase),
    },
    server: {
      port: 5173,
      host: true,
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
    },
  };
});
