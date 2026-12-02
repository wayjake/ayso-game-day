import { useEffect } from "react";
import { isRouteErrorResponse } from "react-router";
import { reportError } from "~/utils/client-log";

// What an error boundary shows in place of a page that couldn't load. Each error
// is reported once to Vercel's logs (utils/client-log.ts) with `where` set to the
// route that caught it, so it can be found there later. A 404 isn't reported.
export function RouteErrorPanel({
  error,
  where,
  backHref = "/dashboard",
  backLabel = "Back to your team",
}: {
  error: unknown;
  where: string;
  backHref?: string;
  backLabel?: string;
}) {
  const status = isRouteErrorResponse(error) ? error.status : null;
  const notFound = status === 404;

  useEffect(() => {
    if (!notFound) reportError(error, where, status);
  }, [error, where, status, notFound]);

  let details = "This page couldn't load. Try again, or head back.";
  if (notFound) details = "That page doesn't exist, or it has moved.";
  else if (import.meta.env.DEV && error instanceof Error) details = error.message;

  return (
    <main className="canvas-top min-h-dvh bg-canvas px-safe pt-24 pb-16">
      <div className="mx-auto max-w-xl">
        <p className="font-display text-6xl font-bold tracking-tight text-line-strong">{notFound ? "404" : "Oops"}</p>
        <h1 className="mt-3 text-xl font-semibold text-ink">{notFound ? "Page not found" : "Something went wrong"}</h1>
        <p className="mt-2 text-lg text-muted">{details}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
          >
            Try again
          </button>
          <a href={backHref} className="inline-flex items-center rounded-lg border border-line px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-2">
            {backLabel}
          </a>
        </div>
      </div>
    </main>
  );
}
