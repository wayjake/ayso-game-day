// Browser side of the logs in utils/log.server.ts. The browser can't write to
// Vercel's runtime logs, so errors caught by an error boundary and slow
// navigations are sent to /api/client-log, which logs them on the server. That
// matters most for failures that never reach the server: no connection, a page
// that couldn't render. Sending is best effort and never throws.

export type ClientFields = Record<string, string | number | boolean | null>;

const MAX_TEXT = 300;

function clip(value: string | undefined, max = MAX_TEXT) {
  if (!value) return null;
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function standalone() {
  if (typeof window === "undefined") return null;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true;
}

/** Sends one report. Only the path is sent, never the query string (it can hold an email). */
export function reportClient(event: string, fields: ClientFields) {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({
      event,
      ...fields,
      path: location.pathname,
      online: navigator.onLine,
      standalone: standalone(),
      visible: document.visibilityState,
      at: new Date().toISOString(),
    });
    const blob = new Blob([body], { type: "application/json" });
    // sendBeacon survives the page being closed or reloaded; fetch is the fallback
    if (!navigator.sendBeacon?.("/api/client-log", blob)) {
      void fetch("/api/client-log", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {
    // Logging must never break the page
  }
}

/** Reports an error caught by an error boundary, with where it happened (the route) */
export function reportError(error: unknown, where: string, status: number | null = null) {
  const e = error instanceof Error ? error : null;
  reportClient("client.error", {
    where,
    status,
    error_name: e?.name ?? typeof error,
    error_message: clip(e?.message ?? String(error)),
    error_stack: clip(e?.stack?.split("\n").slice(0, 6).join("\n"), 900),
  });
}
