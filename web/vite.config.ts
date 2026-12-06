import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

function developmentRuntimeReset(): Plugin {
  return {
    name: "development-runtime-reset",
    apply: "serve",
    configureServer(server) {
      // Production workers deliberately bypass /api/. Keeping the reset page
      // under that prefix provides a recovery route even when an older worker
      // owns every ordinary navigation and would otherwise serve stale HTML.
      server.middlewares.use("/api/dev-runtime-reset", (request, response) => {
        if (request.method !== "GET") {
          response.statusCode = 405;
          response.end("Method not allowed");
          return;
        }
        const requestUrl = new URL(request.url ?? "/", "http://localhost");
        const requestedNext = requestUrl.searchParams.get("next") ?? "/scenarios";
        const next = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/scenarios";
        response.statusCode = 200;
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.setHeader("Cache-Control", "no-store, max-age=0");
        response.setHeader("Clear-Site-Data", '"cache"');
        response.end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Refreshing local app</title></head>
<body><p>Refreshing the local application…</p><script>
(async()=>{try{if('serviceWorker'in navigator){const registrations=await navigator.serviceWorker.getRegistrations();await Promise.all(registrations.map((registration)=>registration.unregister()));}if('caches'in window){const keys=await caches.keys();await Promise.all(keys.map((key)=>caches.delete(key)));}}finally{location.replace(${JSON.stringify(next)});}})();
</script></body></html>`);
      });
    },
  };
}

export default defineConfig({
  plugins: [
    developmentRuntimeReset(),
    react(),
    VitePWA({
      // Deployments must activate the new shell and chunk graph together.
      // Prompted updates can leave a user on an old service-worker cache while
      // the hosting platform serves a newer index.html.
      registerType: "autoUpdate",
      manifestFilename: "site.webmanifest",
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon.png",
        "pwa-192x192.png",
        "pwa-512x512.png",
        "pwa-maskable-512x512.png",
        "offline.html",
        "journal/urban-heat-democratization.pdf",
        "journal/urban-heat-democratization.md",
        "journal/urban-heat-democratization.docx",
        "methods/cheeger-bottlenecks-method.pdf",
        "methods/cheeger-bottlenecks-method.md",
        "methods/cheeger-bottlenecks-method.docx",
        "methods/low-cooling-access-method.pdf",
        "methods/low-cooling-access-method.md",
        "methods/low-cooling-access-method.docx",
        "methods/scenario-interventions-method.pdf",
        "methods/scenario-interventions-method.md",
        "methods/scenario-interventions-method.docx",
      ],
      manifest: {
        id: "/",
        name: "Urban Heat Democratization",
        short_name: "Urban Heat",
        description: "Open, public-interest urban heat evidence, research monograph, and transparent mitigation planning tools.",
        theme_color: "#0d4963",
        background_color: "#f6f8f7",
        display: "standalone",
        display_override: ["window-controls-overlay", "standalone", "browser"],
        start_url: "/",
        scope: "/",
        lang: "en-US",
        categories: ["education", "utilities", "weather"],
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,ico,png,svg,jpg,webp,avif,woff,woff2,ttf,pdf,docx,md}"],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/journal\//, /^\/methods\//],
        runtimeCaching: [
          {
            urlPattern: /\/(?:journal|methods)\/.+\.(?:pdf|md|docx)$/i,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "uhd-research-monograph",
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\/api\/v1\/(?:cities|city-experiences|scenarios|cost-sources|interventions|robustness|mitigation-lab|bundled-packages|artifacts|address-advice|runs|auth|workspaces)/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "uhd-workbench-api",
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "uhd-workbench-pages",
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: ({ url, request }) =>
              !url.pathname.startsWith("/src/")
              && !url.pathname.startsWith("/node_modules/")
              && !url.pathname.startsWith("/@vite")
              && !url.pathname.startsWith("/@react-refresh")
              && !url.pathname.startsWith("/__vite")
              && (["script", "style", "font", "image", "worker"].includes(request.destination)
                || url.pathname.startsWith("/assets/")),
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "uhd-workbench-assets-v2",
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": "/src",
    },
    dedupe: [
      "react",
      "react-dom",
      "@tanstack/react-query",
      "@tanstack/react-router",
      "@tanstack/react-table",
      "@tanstack/react-form",
    ],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "@tanstack/react-query",
      "@tanstack/react-router",
      "@tanstack/react-table",
      "@tanstack/react-form",
      "d3",
      "katex",
      "maplibre-gl",
      "posthog-js",
      "workbox-window",
    ],
  },
  build: {
    // The map stack is already lazy-loaded from CityHeatMap via dynamic import.
    // Keep a higher warning threshold so the dedicated cartography chunk does not
    // masquerade as an initial-load regression during normal builds.
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.includes("node_modules/maplibre-gl")) {
            return "maplibre-core";
          }
          if (id.includes("node_modules/@maplibre/maplibre-gl-style-spec")) {
            return "maplibre-style-spec";
          }
          if (
            id.includes("node_modules/@maplibre/geojson-vt")
            || id.includes("node_modules/@mapbox/vector-tile")
            || id.includes("node_modules/@maplibre/vt-pbf")
            || id.includes("node_modules/pbf")
            || id.includes("node_modules/protocol-buffers-schema")
          ) {
            return "maplibre-tiles";
          }
          if (
            id.includes("node_modules/@maplibre/mlt")
            || id.includes("node_modules/murmurhash-js")
          ) {
            return "maplibre-support";
          }
          if (id.includes("node_modules/@tanstack")) {
            return "tanstack-vendor";
          }
          if (
            id.includes("node_modules/react/")
            || id.includes("node_modules/react-dom/")
            || id.includes("node_modules/scheduler/")
          ) {
            return "react-vendor";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== "true",
    ws: process.env.DISABLE_HMR !== "true",
    watch: process.env.DISABLE_HMR === "true" ? null : {},
  },
});
