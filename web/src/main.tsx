import React from "react";
import ReactDOM from "react-dom/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";

import { router } from "./router";
import { AnalyticsConsent } from "./components/analytics-consent";
import { PwaControls } from "./components/pwa-controls";
import { AppFeedback } from "./components/app-feedback";
import { feedback, mutationWantsErrorToast, userFacingError } from "./lib/feedback";
import { initializeAnalytics } from "./lib/analytics";
import { defaultSeo, setPageSeo } from "./lib/seo";
import "katex/dist/katex.min.css";
import "./styles.css";

const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutationWantsErrorToast(mutation.meta)) {
        feedback.error(userFacingError(error, "The change could not be completed. Please try again."), {
          id: `mutation:${String(mutation.mutationId)}`,
          attention: "polite",
        });
      }
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      // The API client already performs one fast retry for safe requests.
      // Avoid a second retry layer that makes an unavailable service feel slow.
      retry: false,
    },
    mutations: {
      retry: 0,
    },
  },
});

setPageSeo(defaultSeo);
initializeAnalytics();

const DEV_SERVICE_WORKER_RESET_KEY = "uhd.dev-service-worker-reset";

async function prepareDevelopmentRuntime() {
  if (!import.meta.env.DEV || !("serviceWorker" in navigator)) return true;
  const wasControlled = Boolean(navigator.serviceWorker.controller);
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    if ("caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys
        .filter((key) => key.startsWith("uhd-") || key.startsWith("workbox-"))
        .map((key) => window.caches.delete(key)));
    }
  } catch {
    // Storage may be restricted. Development must still remain usable.
  }

  if (wasControlled) {
    try {
      if (window.sessionStorage.getItem(DEV_SERVICE_WORKER_RESET_KEY) !== "1") {
        window.sessionStorage.setItem(DEV_SERVICE_WORKER_RESET_KEY, "1");
        window.location.reload();
        return false;
      }
    } catch {
      // If session storage is unavailable, continue without risking a reload loop.
    }
  } else {
    try {
      window.sessionStorage.removeItem(DEV_SERVICE_WORKER_RESET_KEY);
    } catch {
      // Ignore privacy-mode storage restrictions.
    }
  }
  return true;
}

function renderApplication() {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <AnalyticsConsent />
        <PwaControls />
        <AppFeedback />
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

void prepareDevelopmentRuntime().then((ready) => {
  if (ready) renderApplication();
});
