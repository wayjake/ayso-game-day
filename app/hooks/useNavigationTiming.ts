import { useEffect, useRef } from "react";
import { useNavigation, useRevalidator } from "react-router";
import { reportClient } from "~/utils/client-log";

// Reports page changes and background refreshes that take longer than this.
// Quick ones aren't reported, so the logs only show the waits people feel.
const SLOW_MS = 1000;

type Started = { to: string; at: number };

function report(kind: "navigation" | "revalidation", started: Started) {
  const ms = Math.round(performance.now() - started.at);
  if (ms >= SLOW_MS) reportClient("client.slow", { kind, ms, to: started.to });
}

/**
 * Times navigations (a link, a form) and background refreshes (the polls on
 * Messages and the feed, and pull-to-refresh) from the browser's side. Only the
 * slow ones are sent to the logs, as `client.slow`, with the path they went to.
 */
export function useNavigationTiming() {
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const navStart = useRef<Started | null>(null);
  const revalStart = useRef<Started | null>(null);

  useEffect(() => {
    if (navigation.state !== "idle") {
      navStart.current ??= { to: navigation.location?.pathname ?? window.location.pathname, at: performance.now() };
    } else if (navStart.current) {
      report("navigation", navStart.current);
      navStart.current = null;
    }
  }, [navigation.state, navigation.location?.pathname]);

  useEffect(() => {
    if (revalidator.state !== "idle") {
      revalStart.current ??= { to: window.location.pathname, at: performance.now() };
    } else if (revalStart.current) {
      report("revalidation", revalStart.current);
      revalStart.current = null;
    }
  }, [revalidator.state]);
}
