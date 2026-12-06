import { useEffect, useRef, useState } from "react";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";

import { subscribeToFeedback, type FeedbackKind, type FeedbackMessage } from "../lib/feedback";

type Toast = Required<Pick<FeedbackMessage, "kind" | "message">> & { id: string };

const TOAST_LIMIT = 3;
const DEFAULT_DURATION_MS = 5000;

function toastIcon(kind: FeedbackKind) {
  return kind === "success" ? "✓" : kind === "error" ? "!" : "i";
}

function useToastQueue() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<string, number>());

  useEffect(() => subscribeToFeedback((incoming) => {
    const id = incoming.id ?? `${incoming.kind}:${incoming.message}`;
    setToasts((current) => {
      if (current.some((toast) => toast.id === id)) return current;
      return [...current, { id, kind: incoming.kind, message: incoming.message }].slice(-TOAST_LIMIT);
    });
    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
      timers.current.delete(id);
    }, incoming.durationMs ?? DEFAULT_DURATION_MS);
    const previous = timers.current.get(id);
    if (previous) window.clearTimeout(previous);
    timers.current.set(id, timer);
  }), []);

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  return { toasts, dismiss: (id: string) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  } };
}

export function AppFeedback() {
  const fetching = useIsFetching();
  const mutating = useIsMutating();
  const active = fetching + mutating > 0;
  const [visible, setVisible] = useState(false);
  const { toasts, dismiss } = useToastQueue();

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), 250);
    return () => window.clearTimeout(timer);
  }, [active]);

  return (
    <>
      <div className={`app-activity-bar ${visible ? "is-visible" : ""}`} role="status" aria-live="polite" aria-label="Updating">
        <span className="app-spinner" aria-hidden="true" />
        <span>{mutating > 0 ? "Saving changes…" : "Updating evidence…"}</span>
      </div>
      <div className="app-toast-viewport" aria-label="Notifications">
        {toasts.map((toast) => (
          <div key={toast.id} className={`app-toast app-toast-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
            <span className="app-toast-icon" aria-hidden="true">{toastIcon(toast.kind)}</span>
            <span>{toast.message}</span>
            <button type="button" className="app-toast-dismiss" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification">×</button>
          </div>
        ))}
      </div>
    </>
  );
}
