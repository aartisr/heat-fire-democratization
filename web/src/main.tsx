import React from "react";
import ReactDOM from "react-dom/client";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";

import { router } from "./router";
import { AnalyticsConsent } from "./components/analytics-consent";
import { PwaControls } from "./components/pwa-controls";
import { AppFeedback } from "./components/app-feedback";
import { feedback, isExpectedQueryCancellation, queryFailureCause, querySurfaceLabel, userFacingError } from "./lib/feedback";
import { initializeAnalytics } from "./lib/analytics";
import { defaultSeo, setPageSeo } from "./lib/seo";
import "katex/dist/katex.min.css";
import "./styles.css";

const pendingQueryFailures = new Map<string, string>();
let queryFailureTimer: ReturnType<typeof setTimeout> | null = null;

function reportQueryFailure(queryKey: readonly unknown[], error: unknown) {
  const label = querySurfaceLabel(queryKey);
  pendingQueryFailures.set(label, queryFailureCause(error));
  if (queryFailureTimer) clearTimeout(queryFailureTimer);
  queryFailureTimer = setTimeout(() => {
    const failures = [...pendingQueryFailures.entries()];
    pendingQueryFailures.clear();
    queryFailureTimer = null;
    if (!failures.length) return;
    const labels = failures.map(([surface]) => surface);
    const causes = [...new Set(failures.map(([, cause]) => cause))];
    const subject = labels.length === 1
      ? labels[0]
      : labels.length <= 3
        ? labels.join(", ")
        : `${labels.slice(0, 3).join(", ")} and ${labels.length - 3} more evidence sources`;
    feedback.error(`${subject} could not load. ${causes.join(" ")} Retry after the API is available.`, {
      id: "query-failure-burst",
      durationMs: 7000,
    });
  }, 150);
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.state.data === undefined && query.meta?.silent !== true && !isExpectedQueryCancellation(error)) {
        // Several city-dependent queries can fail together when the API is
        // unavailable. Collapse the burst, but preserve the exact evidence
        // surfaces and cause so the message remains actionable and truthful.
        reportQueryFailure(query.queryKey, error);
      }
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.meta?.silent !== true) feedback.error(userFacingError(error, "The change could not be saved. Please try again."), { id: `mutation:${String(mutation.mutationId)}` });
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
