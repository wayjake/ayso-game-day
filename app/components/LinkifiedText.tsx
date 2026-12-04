import { Fragment, useMemo } from "react";
import { useNavigate } from "react-router";
import { linkify, samePageOrigin } from "~/utils/linkify";
import { cx } from "~/components/ui";

// Plain text with its links tappable: URLs, www., common bare domains and
// emails are found as the text is shown (utils/linkify.ts), so nobody types
// HTML and nothing changes in what's stored. Links open in a new tab, which
// on a phone is the browser; links into BenchTalk itself open in place, since
// the installed iPhone app doesn't share its sign-in with Safari.
//
// `onDark` is for text on a primary background (your own chat bubbles).
export function LinkifiedText({ text, onDark = false }: { text: string; onDark?: boolean }) {
  const navigate = useNavigate();
  const parts = useMemo(() => linkify(text), [text]);
  return (
    <>
      {parts.map((part, i) =>
        part.kind === "text" ? (
          <Fragment key={i}>{part.text}</Fragment>
        ) : (
          <a
            key={i}
            href={part.href}
            target={part.href.startsWith("mailto:") ? undefined : "_blank"}
            rel="noopener noreferrer"
            onClick={(e) => {
              if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              const path = samePageOrigin(part.href, window.location.origin);
              if (path == null) return;
              e.preventDefault();
              navigate(path);
            }}
            className={cx(
              "font-medium underline underline-offset-2 [overflow-wrap:anywhere]",
              onDark ? "text-white decoration-white/60 hover:decoration-white" : "text-primary decoration-primary/40 hover:decoration-primary"
            )}
          >
            {part.text}
          </a>
        )
      )}
    </>
  );
}
