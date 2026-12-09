import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // amazon-cognito-identity-js expects a Node-style `global`.
  define: { global: "globalThis" },
  build: {
    rollupOptions: {
      output: {
        // Long-lived vendor chunks; everything else splits per route.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/.test(id)) return "react";
          if (/amazon-cognito-identity-js|@aws-crypto|[\\/]buffer[\\/]|isomorphic-unfetch|js-cookie/.test(id)) return "cognito";
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
} as never);
