import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// A new build identifier changes the app bundle and therefore the service worker precache.
const buildId = new Date().toISOString();

export default defineConfig({
  define: { __APP_BUILD_ID__: JSON.stringify(buildId) },
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      manifest: {
        name: "es.calados",
        short_name: "es.calados",
        description: "Monte e organize escalas mensais com simplicidade.",
        start_url: "/",
        display: "standalone",
        background_color: "#f5f5f3",
        theme_color: "#f5f5f3",
        icons: [{ src: "/brand-mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg}"],
        navigateFallback: "/index.html",
      },
    }),
  ],
  optimizeDeps: { include: ["fflate", "html-to-image", "jspdf", "jspdf-autotable"] },
  server: { host: "0.0.0.0", port: 8080 },
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
  },
});
