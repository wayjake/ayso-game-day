import type { ReactNode } from "react";
import { Link } from "react-router";
import { CaretRight, Clock, MapPin, Sneaker, SoccerBall, Timer } from "@phosphor-icons/react";
import { Badge, DateTile, HomeAwayBadge, cx } from "~/components/ui";
import { formatGameDate, formatGameTime, formatTimeRange } from "~/utils/dates";
import { changeMarks } from "~/utils/event-changes";
import type { EventNotice } from "~/utils/event-notice";

// The event under a schedule notice in the team chat, as it was when the
// notice went out: a change shows the old details crossed out next to the new
// ones (like families' schedule cards), a cancel crosses the whole event out.

export function EventNoticeCard({ notice, href, align }: { notice: EventNotice; href?: string | null; align: "start" | "end" }) {
  const { after, kind } = notice;
  const isGame = notice.eventType === "game";
  const cancelled = kind === "cancelled";
  const changed = kind === "changed" && notice.before ? changeMarks(notice.before, after) : null;
  const time = (start: string | null, end: string | null) => (isGame ? formatGameTime(start) : formatTimeRange(start, end)) || "Time TBD";
  const day = (iso: string) => formatGameDate(iso, { weekday: "short", month: "short", day: "numeric" });

  const body = (
    <>
      <span aria-hidden className={cx("absolute inset-y-0 left-0 w-1", isGame ? "bg-game" : "bg-practice")} />
      <div className="flex gap-3 p-3 pl-4">
        <DateTile iso={after.date} kind={isGame ? "game" : "practice"} className={cx("self-start", cancelled && "opacity-60")} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cx("flex items-center gap-1 text-xs font-bold uppercase tracking-wider", isGame ? "text-game" : "text-practice")}>
              {isGame ? <SoccerBall size={14} weight="fill" /> : <Sneaker size={14} weight="fill" />}
              {isGame ? "Game" : "Practice"}
            </span>
            {isGame && <HomeAwayBadge homeAway={notice.homeAway} />}
            {kind === "cancelled" && <Badge tone="danger">Cancelled</Badge>}
            {kind === "restored" && <Badge tone="success">Back on</Badge>}
            {changed && <Badge tone="warning">Changed</Badge>}
          </div>
          <p className={cx("mt-0.5 font-display text-lg font-bold leading-tight tracking-tight", cancelled && "text-muted line-through")}>
            {notice.title ?? formatGameDate(after.date, { weekday: "long" })}
          </p>
          <div className={cx("mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted", cancelled && "line-through")}>
            {changed?.date ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <Was>{day(changed.date)}</Was>
                <Now>{day(after.date)}</Now>
              </span>
            ) : (
              <span>{day(after.date)}</span>
            )}
            <span className="flex flex-wrap items-center gap-1.5">
              <Clock size={16} className="text-subtle" aria-hidden />
              {changed?.time ? (
                <>
                  <Was>{time(changed.time.start, changed.time.end)}</Was>
                  <Now>{time(after.start, after.end)}</Now>
                </>
              ) : (
                time(after.start, after.end)
              )}
            </span>
            {(after.arriveBy || changed?.arriveBy) && (
              <span className="flex flex-wrap items-center gap-1.5">
                <Timer size={16} className="text-subtle" aria-hidden />
                {changed && "arriveBy" in changed ? (
                  after.arriveBy ? (
                    <>
                      Arrive by {changed.arriveBy && <Was>{formatGameTime(changed.arriveBy)}</Was>}
                      <Now>{formatGameTime(after.arriveBy)}</Now>
                    </>
                  ) : (
                    <Was>Arrive by {formatGameTime(changed.arriveBy!)}</Was>
                  )
                ) : (
                  <>Arrive by {formatGameTime(after.arriveBy)}</>
                )}
              </span>
            )}
            {changed && "location" in changed ? (
              <span className="flex min-w-0 items-start gap-1.5">
                <MapPin size={16} className="mt-0.5 shrink-0 text-subtle" aria-hidden />
                <span className="min-w-0">
                  {changed.location && <Was>{changed.location}</Was>} <Now>{after.location || "Place to be set"}</Now>
                </span>
              </span>
            ) : (
              after.location && (
                <span className="flex min-w-0 items-start gap-1.5">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-subtle" aria-hidden />
                  <span className="break-words">{after.location}</span>
                </span>
              )
            )}
          </div>
          {notice.laterInSeries > 0 && (
            <p className="mt-1 text-sm text-muted">
              And the {notice.laterInSeries === 1 ? "next practice" : `${notice.laterInSeries} later practices`} in the series
            </p>
          )}
        </div>
        {href && <CaretRight size={16} className="shrink-0 self-center text-subtle" aria-hidden />}
      </div>
    </>
  );

  const className = cx(
    "relative mt-1 block w-full max-w-[85%] overflow-hidden rounded-2xl bg-surface text-left ring-1 ring-line sm:max-w-[70%]",
    align === "end" ? "self-end" : "self-start",
    href && "transition hover:ring-line-strong"
  );
  return href ? (
    <Link to={href} className={className} aria-label={`Open the ${isGame ? "game" : "practice"}`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

// A notified change: the old value crossed out, the new one highlighted
export function Was({ children }: { children: ReactNode }) {
  return (
    <s className="text-subtle decoration-1">
      <span className="sr-only">was </span>
      {children}
    </s>
  );
}

export function Now({ children }: { children: ReactNode }) {
  return (
    <mark className="break-words rounded bg-warning-soft px-1 font-semibold text-ink">
      <span className="sr-only">now </span>
      {children}
    </mark>
  );
}
