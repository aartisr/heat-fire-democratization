export type FeedbackKind = "info" | "success" | "error";

export type FeedbackMessage = {
  kind: FeedbackKind;
  message: string;
  id?: string;
  durationMs?: number;
  attention?: "polite" | "assertive";
  dedupeWindowMs?: number;
};

type FeedbackListener = (message: FeedbackMessage) => void;

const listeners = new Set<FeedbackListener>();

export function subscribeToFeedback(listener: FeedbackListener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function publishFeedback(message: FeedbackMessage) {
  listeners.forEach((listener) => listener(message));
}

export const feedback = {
  info: (message: string, options: Omit<FeedbackMessage, "kind" | "message"> = {}) => publishFeedback({ ...options, kind: "info", message }),
  success: (message: string, options: Omit<FeedbackMessage, "kind" | "message"> = {}) => publishFeedback({ ...options, kind: "success", message }),
  error: (message: string, options: Omit<FeedbackMessage, "kind" | "message"> = {}) => publishFeedback({ ...options, kind: "error", message }),
};

/** Global toasts are opt-in; section-level feedback is the default. */
export function mutationWantsErrorToast(meta: Record<string, unknown> | undefined) {
  return meta?.notifyOnError === true;
}

export function userFacingError(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

const QUERY_SURFACE_LABELS: Record<string, string> = {
  cities: "City catalog",
  "city-experience": "City evidence summary",
  "city-map": "Spatial comparison map",
  "city-benchmark-suite": "Benchmark evidence",
  "planner-validation": "Planner validation",
  "robustness-lab": "Robustness evidence",
  "cost-sources": "Cost evidence",
  interventions: "Intervention catalog",
  scenarios: "Scenario records",
  "scenario-preview": "Planning preview",
  runs: "Run history",
};

export function querySurfaceLabel(queryKey: readonly unknown[]) {
  const key = typeof queryKey[0] === "string" ? queryKey[0] : "";
  return QUERY_SURFACE_LABELS[key] ?? "Supporting evidence";
}

export function isExpectedQueryCancellation(error: unknown) {
  if (!(error instanceof Error || error instanceof DOMException)) return false;
  return error.name === "AbortError" || error.name === "CancelledError" || /request cancel(?:led|ed)/i.test(error.message);
}

export function queryFailureCause(error: unknown) {
  const message = userFacingError(error, "The request failed.");
  if (/timed out/i.test(message)) return "The request timed out.";
  if (/failed to fetch|networkerror|load failed/i.test(message)) return "The API could not be reached.";
  const status = message.match(/status\s+(\d{3})/i)?.[1];
  if (status) return `The API returned status ${status}.`;
  return "The API request failed.";
}
