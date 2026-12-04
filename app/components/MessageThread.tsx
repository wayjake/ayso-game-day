import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, useFetcher, useFetchers, useLocation, useRevalidator, useSubmit } from "react-router";
import { ArrowBendUpLeft, ArrowClockwise, ArrowLeft, CaretDown, ChatCircle, Check, CheckCircle, Checks, EnvelopeSimple, PaperPlaneRight, PencilSimple, Trash } from "@phosphor-icons/react";
import { formatMessageDateTime, formatMessageTime, formatReadTime, parseDbTimestamp, APP_TIME_ZONE } from "~/utils/dates";
import { readersOf, type MessageReader, type ReadReceipts } from "~/utils/read-receipts";
import { REACTIONS } from "~/utils/reactions";
import { isId } from "~/utils/ids";
import { Badge, Button, cx } from "~/components/ui";
import { Sheet, SheetTitle } from "~/components/Sheet";
import { StaffBadge } from "~/components/StaffBadge";
import { EventNoticeCard } from "~/components/EventNoticeCard";
import { TaskNoticeCard } from "~/components/TaskNoticeCard";
import { LinkifiedText } from "~/components/LinkifiedText";
import type { TaskNotice } from "~/utils/task-notice";
import type { EventNotice } from "~/utils/event-notice";
import type { StaffRole } from "~/utils/team-roles";
import { typingLabel, useConversationRealtime, type RealtimeConfig, type Typist, type TypingWhere } from "~/hooks/useConversationRealtime";
import { useOutbox } from "~/components/Outbox";
import { failureText, outgoingFor, type OutboxItem } from "~/utils/outbox";

// Chat thread shared by the coach dashboard and the family app. The route's
// action handles `_action=send` (a `body`, and `replyTo` for a thread reply)
// and `_action=react` (`messageId`, `emoji`; toggles), and with canDelete
// `_action=delete` (`messageId`). Its loader marks the
// conversation read, so polling it while open keeps the read marker current.
//
// Tap a message to react or reply, or (canDelete: direct threads) delete your own. Replies live in a thread under the message
// (one level deep), opened with ?thread=<id> so a notification can link to it.
//
// With realtime set up (Ably), new messages and reactions arrive the moment
// they're posted and polling drops to a slow safety net.
//
// layout="window" (the default) scrolls the page with the composer fixed to the
// bottom of the screen. layout="pane" does the same on phones, and from lg up
// fills its flex parent: the messages scroll inside it and the composer sits
// at its foot. Which one applies is decided by CSS, and the scroll code checks
// which element actually scrolls, so there's no media query in JS.

export type ReactionView = { emoji: string; count: number; mine: boolean; names: string[] };

export type ThreadMessageView = {
  id: string;
  senderId: string | null; // Null for an email reply from a family with no account
  senderName: string;
  senderIsCoach: boolean;
  senderRole?: StaffRole | null; // Staff role badge; families see it too
  body: string;
  createdAt: string;
  viaEmail?: boolean;
  emailedTo?: string | null;
  /** Coach only: the email didn't go out, and why. Retry sends it again. */
  emailError?: string | null;
  /** The browser's id for the send, once it's saved (the outbox matches on it) */
  clientId?: string | null;
  fullEmail?: string | null;
  announcement?: { id: string; subject: string; ask: "none" | "ack" | "reply" } | null;
  eventNotice?: EventNotice | null;
  taskNotice?: TaskNotice | null;
  reactions?: ReactionView[];
  thread?: { count: number; lastAt: string; names: string[] } | null;
  /** Deleted by its sender: a placeholder, still holding the replies under it */
  deleted?: boolean;
};

/** A message in the list. `pending`: not on the server yet (sending, or failed); `outbox` says which. */
type Shown = ThreadMessageView & { pending?: boolean; outbox?: OutboxItem };

const POLL_MS = 5000;
const POLL_MS_LIVE = 30000; // Realtime connected: polling only catches anything missed
const MAX_LENGTH = 2000;

function dayLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, weekday: "long", month: "short", day: "numeric" }).format(
    parseDbTimestamp(value)
  );
}

export function MessageThread({
  conversationId,
  messages,
  thread = null,
  meId,
  emptyText,
  placeholder = "Write a message",
  widthClass = "max-w-3xl",
  showEmailDetails = false,
  acknowledged,
  composerExtra,
  realtime = null,
  layout = "window",
  initialDraft = null,
  readOnly = null,
  postNote = null,
  acks,
  ackHref,
  eventHref,
  taskHref,
  receipts = null,
  canDelete = false,
}: {
  /** Who has read how far (read receipts). Main list only; thread replies don't show them. */
  receipts?: ReadReceipts | null;
  /** The conversation on screen: its sends wait in the outbox until they're in the list */
  conversationId: string;
  /** Offer Delete on your own messages (direct threads; the server checks too) */
  canDelete?: boolean;
  layout?: "window" | "pane";
  /** Text to start the main composer with, e.g. a drafted task reminder. Fills the box each time it changes. */
  initialDraft?: string | null;
  /** Staff: under announcements that asked for "Got it", who has (by message id) */
  acks?: Record<string, AckSummaryView>;
  /** Staff: the announcement's tracker */
  ackHref?: (announcementId: string) => string;
  /** Where a schedule notice's event card opens */
  eventHref?: (notice: EventNotice) => string | null;
  taskHref?: (taskId: string) => string | null;
  /** Shown instead of the composer when nobody can write here any more */
  readOnly?: string | null;
  /** Shown instead of the main composer when you can't start a message but can still reply and react ("Only staff post") */
  postNote?: string | null;
  messages: ThreadMessageView[];
  /** Ably channel for this conversation and my name for typing indicators; null polls instead */
  realtime?: RealtimeConfig;
  /** The open thread (?thread=), if any */
  thread?: { root: ThreadMessageView; replies: ThreadMessageView[] } | null;
  meId: string;
  emptyText: string;
  placeholder?: string;
  widthClass?: string; // Match the page column so the composer lines up with the thread
  showEmailDetails?: boolean; // Coaches: who a message was emailed to, and full emails
  acknowledged?: string[]; // Parents: announcement messages already answered "Got it" (enables the button)
  composerExtra?: ReactNode; // Inside the form above the composer, e.g. the "Also send by email" checkbox
}) {
  const pane = layout === "pane";
  const scrollerRef = useRef<HTMLDivElement>(null);
  const revalidator = useRevalidator();
  const reactions = usePendingReactions();
  const deletes = usePendingDeletes();
  const optimistic = (m: ThreadMessageView) => deletes.apply(reactions.apply(m));
  // A deleted message stays as a placeholder only while replies hang under it
  const kept = (m: ThreadMessageView) => !m.deleted || Boolean(m.thread);
  const outbox = useOutbox();
  // Sends the list already has (by their id) have left the outbox
  const onList = [...messages, ...(thread ? [thread.root, ...thread.replies] : [])].flatMap((m) => (m.clientId ? [m.clientId] : []));
  const onListKey = onList.join(",");
  useEffect(() => {
    if (onList.length) outbox.delivered(onList);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onListKey]);
  const delivered = new Set(onList);
  const outgoing = outgoingFor(outbox.items, { conversationId, replyTo: null }, delivered);
  const outgoingKey = outgoing.map((i) => `${i.clientId}:${i.status}`).join(",");

  // An event that arrives mid-reload waits for it to finish, then reloads again
  const missed = useRef(false);
  const live = useConversationRealtime(realtime, () => {
    // Loading the thread marks it read, so a hidden tab waits: the
    // visibilitychange tick below reloads it when it's looked at again
    if (document.visibilityState !== "visible") return;
    if (revalidator.state === "idle") revalidator.revalidate();
    else missed.current = true;
  });
  useEffect(() => {
    if (revalidator.state === "idle" && missed.current) {
      missed.current = false;
      revalidator.revalidate();
    }
  }, [revalidator]);

  // Poll while the tab is visible, and catch up as soon as it comes back
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible" && revalidator.state === "idle") revalidator.revalidate();
    };
    const timer = setInterval(tick, live.connected ? POLL_MS_LIVE : POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [revalidator, live.connected]);

  // Stay pinned to the newest message when the user is already near it
  const lastId = messages[messages.length - 1]?.id ?? "";
  const firstRender = useRef(true);
  useLayoutEffect(() => {
    // The pane scrolls itself only where its CSS makes it scrollable (lg up)
    const el = scrollerRef.current;
    const inPane = el && getComputedStyle(el).overflowY === "auto" ? el : null;
    const nearBottom = inPane
      ? inPane.scrollTop + inPane.clientHeight >= inPane.scrollHeight - 200
      : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 200;
    if (firstRender.current || nearBottom || outgoing.length) {
      const behavior = firstRender.current ? "instant" : "smooth";
      if (inPane) inPane.scrollTo({ top: inPane.scrollHeight, behavior });
      else window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
    }
    firstRender.current = false;
  }, [lastId, outgoingKey]);

  const shown: Shown[] = [...messages, ...outgoing.map((item) => outgoingMessage(item, meId))];

  return (
    // Bottom padding leaves room for the fixed composer
    <div className={cx("pb-28", pane && "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:pb-0")}>
      <div ref={scrollerRef} className={cx(pane && "lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-6 lg:pt-2")}>
        {shown.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted">{emptyText}</p>
        ) : (
          <MessageList
            messages={shown.map(optimistic).filter(kept)}
            meId={meId}
            canDelete={canDelete}
            showEmailDetails={showEmailDetails}
            acknowledged={acknowledged}
            canReply={!readOnly}
            acks={acks}
            ackHref={ackHref}
            eventHref={eventHref}
            taskHref={taskHref}
            receipts={receipts}
          />
        )}
      </div>

      {readOnly || postNote ? (
        <p
          className={cx(
            "fixed inset-x-0 bottom-0 z-20 border-t border-line bg-canvas/95 px-safe pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-sm text-muted backdrop-blur",
            pane && "lg:static lg:z-auto lg:shrink-0 lg:pb-4"
          )}
        >
          {readOnly || postNote}
        </p>
      ) : (
        <Composer
          conversationId={conversationId}
          placeholder={placeholder}
          className={cx(
            "fixed inset-x-0 bottom-0 z-20 border-t border-line bg-canvas/95 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur",
            pane && "lg:static lg:z-auto lg:shrink-0 lg:pb-4"
          )}
          innerClassName={cx("mx-auto w-full px-safe", widthClass, pane && "lg:max-w-none")}
          extra={composerExtra}
          initialDraft={initialDraft}
          onTyping={live.setTyping}
          typists={live.typists.filter((t) => t.where == null)}
        />
      )}

      {thread && (
        <ThreadPanel
          key={thread.root.id}
          conversationId={conversationId}
          delivered={delivered}
          root={optimistic(thread.root)}
          replies={thread.replies.map(optimistic).filter((m) => !m.deleted)}
          meId={meId}
          canDelete={canDelete}
          showEmailDetails={showEmailDetails}
          widthClass={widthClass}
          onTyping={live.setTyping}
          typists={live.typists.filter((t) => t.where === thread.root.id)}
          readOnly={readOnly}
          acks={acks}
          ackHref={ackHref}
          eventHref={eventHref}
          taskHref={taskHref}
        />
      )}
    </div>
  );
}

// A thread over the whole screen: the message, then its replies, with its own composer
function ThreadPanel({
  conversationId,
  delivered,
  root,
  replies,
  meId,
  showEmailDetails,
  widthClass,
  onTyping,
  typists,
  readOnly,
  acks,
  ackHref,
  eventHref,
  taskHref,
  canDelete,
}: {
  acks?: Record<string, AckSummaryView>;
  ackHref?: (announcementId: string) => string;
  eventHref?: (notice: EventNotice) => string | null;
  taskHref?: (taskId: string) => string | null;
  canDelete: boolean;
  conversationId: string;
  /** The ids the list has already, so a send that landed isn't shown twice */
  delivered: ReadonlySet<string>;
  root: ThreadMessageView;
  replies: ThreadMessageView[];
  meId: string;
  showEmailDetails: boolean;
  widthClass: string;
  onTyping: (where: TypingWhere) => void;
  typists: Typist[];
  readOnly: string | null;
}) {
  const { pathname } = useLocation();
  const outbox = useOutbox();
  const scroller = useRef<HTMLDivElement>(null);
  const outgoing = outgoingFor(outbox.items, { conversationId, replyTo: root.id }, delivered);
  const outgoingKey = outgoing.map((i) => `${i.clientId}:${i.status}`).join(",");
  const shown: Shown[] = [...replies, ...outgoing.map((item) => outgoingMessage(item, meId))];
  const people = [...new Set([root.senderName, ...replies.map((r) => r.senderName)].map((n) => n.split(" ")[0]))];

  // The page behind shouldn't scroll while the thread is open
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, []);

  const lastId = shown[shown.length - 1]?.id ?? "";
  const firstRender = useRef(true);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 200;
    if (firstRender.current || nearBottom || outgoing.length) {
      el.scrollTo({ top: el.scrollHeight, behavior: firstRender.current ? "instant" : "smooth" });
    }
    firstRender.current = false;
  }, [lastId, outgoingKey]);

  return (
    <div role="dialog" aria-label="Thread" className="fixed inset-0 z-50 flex flex-col bg-canvas pt-[var(--safe-top)]">
      <div className="border-b border-line bg-canvas/95 backdrop-blur">
        <div className={cx("mx-auto flex w-full items-center gap-3 px-safe py-3", widthClass)}>
          <Link
            to={pathname}
            replace
            preventScrollReset
            className="tap -ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Back to the chat"
          >
            <ArrowLeft size={20} weight="bold" />
          </Link>
          <div className="min-w-0">
            <h2 className="font-semibold leading-tight">Thread</h2>
            <p className="truncate text-xs text-muted">{people.join(", ")}</p>
          </div>
        </div>
      </div>

      <div ref={scroller} className="flex-1 overflow-y-auto overscroll-contain">
        <div className={cx("mx-auto w-full px-safe pb-4", widthClass)}>
          <MessageList messages={[root]} meId={meId} showEmailDetails={showEmailDetails} acks={acks} ackHref={ackHref} eventHref={eventHref} taskHref={taskHref} canDelete={canDelete} />
          <div className="my-3 flex items-center gap-3 text-xs font-semibold text-subtle">
            <span className="h-px flex-1 bg-line" />
            {replies.length === 0 ? "No replies yet" : replies.length === 1 ? "1 reply" : `${replies.length} replies`}
            <span className="h-px flex-1 bg-line" />
          </div>
          {shown.length > 0 && (
            <MessageList messages={shown} meId={meId} showEmailDetails={showEmailDetails} after={root.createdAt} canDelete={canDelete} />
          )}
        </div>
      </div>

      {readOnly ? (
        <p className="border-t border-line bg-canvas px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-sm text-muted">{readOnly}</p>
      ) : (
        <Composer
          conversationId={conversationId}
          replyTo={root.id}
          placeholder="Reply…"
          autoFocus
          onTyping={onTyping}
          typists={typists}
          className="border-t border-line bg-canvas pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          innerClassName={cx("mx-auto w-full px-safe", widthClass)}
        />
      )}
    </div>
  );
}

function MessageList({
  messages,
  meId,
  showEmailDetails,
  acknowledged,
  canReply = false,
  after,
  acks,
  ackHref,
  eventHref,
  taskHref,
  receipts = null,
  canDelete = false,
}: {
  eventHref?: (notice: EventNotice) => string | null;
  taskHref?: (taskId: string) => string | null;
  receipts?: ReadReceipts | null;
  /** Offer Delete on your own messages */
  canDelete?: boolean;
  acks?: Record<string, AckSummaryView>;
  ackHref?: (announcementId: string) => string;
  messages: Shown[];
  /** When the list continues from an earlier message (a thread's replies), skip repeating its day */
  after?: string;
  meId: string;
  showEmailDetails: boolean;
  acknowledged?: string[];
  /** Offer "Reply" and show thread links (the main list, not inside a thread) */
  canReply?: boolean;
}) {
  const ackFetcher = useFetcher();
  const submit = useSubmit();
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Shown | null>(null);

  // Tap anywhere else, or Esc, to put the reaction bar away
  useEffect(() => {
    if (selected == null) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(`[data-message="${selected}"]`)) setSelected(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [selected]);

  const react = (messageId: string, emoji: string) => {
    submit(
      { _action: "react", messageId: String(messageId), emoji },
      { method: "post", navigate: false, fetcherKey: `react-${messageId}-${emoji}-${Date.now()}` }
    );
  };

  const remove = (messageId: string) => {
    submit({ _action: "delete", messageId: String(messageId) }, { method: "post", navigate: false, fetcherKey: `delete-${messageId}` });
  };

  const sameSender = (a?: ThreadMessageView, b?: ThreadMessageView) =>
    Boolean(a && b && a.senderId === b.senderId && (a.senderId != null || a.senderName === b.senderName));

  return (
    <>
      <ol className="space-y-1 pb-2" aria-live="polite">
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const mine = m.senderId != null && m.senderId === meId;
          const prevDay = prev?.createdAt ?? after;
          const newDay = !prevDay || dayLabel(prevDay) !== dayLabel(m.createdAt);
          // Reactions or a thread under the previous message break the run
          const prevHasExtras = Boolean(prev?.reactions?.length || (canReply && prev?.thread));
          const grouped = !newDay && sameSender(prev, m) && !prevHasExtras;
          const hasExtras = Boolean(m.reactions?.length || (canReply && m.thread));
          const announcementBody = m.announcement ? m.body.slice(m.announcement.subject.length).trim() : m.body;
          const ackPending = ackFetcher.formData?.get("messageId") === String(m.id);
          const showAck = acknowledged && m.announcement?.ask === "ack";
          const acked = acknowledged?.includes(m.id) || ackPending;
          const isSelected = selected === m.id;
          // Read receipts: only where someone else on the app could read it
          const showReceipts = Boolean(receipts && receipts.participants > 1 && !m.pending && isId(m.id));
          const readers = showReceipts ? readersOf(receipts, m.id, m.senderId) : [];
          // A direct thread has one other reader, so only your own messages say anything
          const readInfo = showReceipts && receipts && (receipts.kind !== "direct" || mine);
          const deletable = canDelete && mine && !m.pending && !m.deleted && !m.announcement && !m.viaEmail && isId(m.id);
          if (m.deleted) {
            return (
              <li key={m.clientId ?? m.id} data-message={m.id}>
                {newDay && (
                  <div className="py-3 text-center text-xs font-semibold uppercase tracking-wider text-subtle">{dayLabel(m.createdAt)}</div>
                )}
                <div className={cx("flex flex-col", mine ? "items-end" : "items-start", !grouped && "mt-2")}>
                  <div className="flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm italic text-muted ring-1 ring-line ring-inset">
                    <Trash size={14} aria-hidden />
                    {mine ? "You deleted this message" : "This message was deleted"}
                  </div>
                  {canReply && m.thread && <ThreadLink m={m} />}
                </div>
              </li>
            );
          }
          return (
            <li key={m.clientId ?? m.id} data-message={m.id}>
              {newDay && (
                <div className="py-3 text-center text-xs font-semibold uppercase tracking-wider text-subtle">{dayLabel(m.createdAt)}</div>
              )}
              <div className={cx("flex flex-col", mine ? "items-end" : "items-start", !grouped && "mt-2")}>
                {(!mine || m.viaEmail) && !grouped && (
                  <div className="mb-0.5 flex items-center gap-1.5 px-1 text-xs font-semibold text-muted">
                    {mine ? "You" : m.senderName}
                    {m.senderRole ? <StaffBadge role={m.senderRole} short /> : m.senderIsCoach && <Badge tone="primary">Coach</Badge>}
                    {m.viaEmail && <Badge>By email</Badge>}
                  </div>
                )}
                <div
                  // Tapping the bubble shows the reaction bar; buttons inside (Got it) keep working
                  onClick={(e) => {
                    if (m.pending || (e.target as Element).closest("button, a, summary")) return;
                    if (window.getSelection()?.toString()) return; // Selecting text, not tapping
                    setSelected(isSelected ? null : m.id);
                  }}
                  className={cx(
                    "max-w-[85%] cursor-pointer whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[15px] leading-snug transition sm:max-w-[70%]",
                    mine ? "bg-primary text-white" : "bg-surface text-ink ring-1 ring-line",
                    m.pending && m.outbox?.status !== "failed" && "cursor-default opacity-60",
                    m.outbox?.status === "failed" && "cursor-default ring-2 ring-danger",
                    isSelected && "ring-2 ring-primary/40 ring-offset-2 ring-offset-canvas"
                  )}
                  title={m.pending ? (m.outbox?.status === "failed" ? "Not sent" : "Sending…") : formatMessageDateTime(m.createdAt)}
                >
                  {m.announcement && (
                    <span className={cx("mb-1 block text-[11px] font-semibold uppercase tracking-wider", mine ? "text-white/70" : "text-muted")}>
                      Announcement
                    </span>
                  )}
                  {m.announcement && <strong className="mb-1 block">{m.announcement.subject}</strong>}
                  <LinkifiedText text={announcementBody} onDark={mine} />
                  {showAck && (
                    <ackFetcher.Form method="post" className="mt-2">
                      <input type="hidden" name="_action" value="ack" />
                      <input type="hidden" name="messageId" value={m.id} />
                      <button
                        type="submit"
                        disabled={acked}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-white disabled:bg-success-soft disabled:text-success"
                      >
                        <Check size={16} weight="bold" />
                        {acked ? "They know you've seen it" : "Got it"}
                      </button>
                    </ackFetcher.Form>
                  )}
                </div>
                {m.outbox?.status === "failed" && <FailedSend item={m.outbox} />}
                {showEmailDetails && m.emailError && !m.emailedTo && !m.deleted && <EmailPin message={m} />}
                {m.eventNotice && <EventNoticeCard notice={m.eventNotice} href={eventHref?.(m.eventNotice)} align={mine ? "end" : "start"} />}
                {m.taskNotice && <TaskNoticeCard notice={m.taskNotice} href={taskHref} align={mine ? "end" : "start"} />}
                {acks?.[m.id] && ackHref && <AckLine summary={acks[m.id]} href={ackHref(acks[m.id].announcementId)} />}

                {isSelected && (
                  <div
                    role="toolbar"
                    aria-label="React or reply"
                    className="mt-1.5 flex items-center gap-0.5 rounded-full bg-surface p-1 shadow-overlay ring-1 ring-line"
                  >
                    {REACTIONS.map((emoji) => {
                      const on = m.reactions?.some((r) => r.emoji === emoji && r.mine);
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            react(m.id, emoji);
                            setSelected(null);
                          }}
                          aria-label={on ? `Remove ${emoji}` : `React ${emoji}`}
                          aria-pressed={on}
                          className={cx(
                            "flex size-10 items-center justify-center rounded-full text-xl transition hover:scale-110 hover:bg-surface-2",
                            on && "bg-primary-soft"
                          )}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                    {canReply && (
                      <Link
                        to={`?thread=${m.id}`}
                        preventScrollReset
                        onClick={() => setSelected(null)}
                        className="ml-1 flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-primary hover:bg-surface-2"
                      >
                        <ArrowBendUpLeft size={16} weight="bold" /> Reply
                      </Link>
                    )}
                  </div>
                )}
                {isSelected && readInfo && receipts && <ReadInfo kind={receipts.kind} readers={readers} />}
                {isSelected && deletable && (
                  <Button
                    variant="danger-soft"
                    size="sm"
                    className="mt-1"
                    onClick={() => {
                      setSelected(null);
                      setConfirming(m);
                    }}
                  >
                    <Trash size={16} weight="bold" /> Delete
                  </Button>
                )}

                {m.reactions && m.reactions.length > 0 && (
                  <div className={cx("mt-1 flex flex-wrap gap-1 px-1", mine && "justify-end")}>
                    {m.reactions.map((r) => (
                      <button
                        key={r.emoji}
                        type="button"
                        onClick={() => react(m.id, r.emoji)}
                        title={r.names.join(", ")}
                        aria-label={`${r.emoji} ${r.count}: ${r.names.join(", ")}${r.mine ? ". Tap to remove yours" : ". Tap to add yours"}`}
                        aria-pressed={r.mine}
                        className={cx(
                          "flex h-7 items-center gap-1 rounded-full px-2 text-sm ring-1 transition",
                          r.mine ? "bg-primary-soft text-primary-ink ring-primary/40" : "bg-surface text-muted ring-line hover:bg-surface-2"
                        )}
                      >
                        <span>{r.emoji}</span>
                        <span className="tabular text-xs font-semibold">{r.count}</span>
                      </button>
                    ))}
                  </div>
                )}

                {canReply && m.thread && <ThreadLink m={m} />}

                {showEmailDetails && m.fullEmail && (
                  <details className="mt-1 max-w-[85%] px-1 text-xs text-muted sm:max-w-[70%]">
                    <summary className="cursor-pointer">Show the full email</summary>
                    <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-2 font-sans">{m.fullEmail}</pre>
                  </details>
                )}
                {m.pending && m.outbox?.status !== "failed" && <span className="mt-0.5 px-1 text-[11px] text-subtle">Sending…</span>}
                {!m.pending && (!sameSender(next, m) || hasExtras || i === messages.length - 1) && (
                  <span className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-subtle">
                    {formatMessageTime(m.createdAt)}
                    {showEmailDetails && m.emailedTo && ` · emailed to ${m.emailedTo}`}
                    {mine && showReceipts && <Ticks read={readers.length > 0} />}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {confirming && <DeleteSheet message={confirming} onDelete={() => remove(confirming.id)} onClose={() => setConfirming(null)} />}
    </>
  );
}

function ThreadLink({ m }: { m: ThreadMessageView }) {
  if (!m.thread) return null;
  return (
    <Link
      to={`?thread=${m.id}`}
      preventScrollReset
      className="mt-1 flex items-center gap-1.5 rounded-lg px-1 py-0.5 text-xs font-semibold text-primary hover:underline"
    >
      <ChatCircle size={14} weight="fill" />
      {m.thread.count === 1 ? "1 reply" : `${m.thread.count} replies`}
      <span className="font-normal text-muted">
        · {m.thread.names.slice(0, 3).join(", ")}
        {m.thread.names.length > 3 && ` +${m.thread.names.length - 3}`} · {formatMessageTime(m.thread.lastAt)}
      </span>
    </Link>
  );
}

// Deleting takes it out of the app, nowhere else: say so before asking
function DeleteSheet({ message, onDelete, onClose }: { message: ThreadMessageView; onDelete: () => void; onClose: () => void }) {
  return (
    <Sheet labelledBy="delete-message-title" onClose={onClose}>
      {(close) => (
        <>
          <SheetTitle
            id="delete-message-title"
            icon={
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-danger-soft text-danger" aria-hidden>
                <Trash size={28} weight="fill" />
              </span>
            }
            title="Delete this message?"
            subtitle="It's removed from this chat for both of you"
          />
          <blockquote className="mt-5 line-clamp-4 whitespace-pre-wrap break-words rounded-xl bg-surface-2 px-3.5 py-2.5 text-[15px] leading-snug text-ink">
            {message.body}
          </blockquote>
          {message.emailedTo && (
            <p className="mt-4 flex gap-3 rounded-xl bg-warning-soft p-3 text-sm text-ink">
              <EnvelopeSimple size={20} weight="fill" className="mt-0.5 shrink-0 text-warning" aria-hidden />
              <span>
                This was also emailed to <strong className="break-all">{message.emailedTo}</strong>. Deleting it here won't unsend
                the email: they keep it in their inbox.
              </span>
            </p>
          )}
          <p className="mt-4 text-sm text-muted">
            If they've already seen it, it can stay in a notification on their phone, or on their screen until the app refreshes.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Button
              variant="danger"
              size="lg"
              onClick={() => {
                onDelete();
                close();
              }}
            >
              Delete message
            </Button>
            <Button variant="secondary" size="lg" onClick={close}>
              Cancel
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function Composer({
  conversationId,
  replyTo,
  placeholder,
  className,
  innerClassName,
  extra,
  autoFocus = false,
  onTyping,
  typists = [],
  initialDraft = null,
}: {
  conversationId: string;
  initialDraft?: string | null;
  onTyping?: (where: TypingWhere) => void;
  typists?: Typist[];
  replyTo?: string;
  placeholder: string;
  className: string;
  innerClassName: string;
  extra?: ReactNode;
  autoFocus?: boolean;
}) {
  const outbox = useOutbox();
  const location = useLocation();
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(initialDraft ?? "");
  const id = `message-body-${replyTo ?? "main"}`;

  // A new draft handed in (the page stays mounted between conversations)
  useEffect(() => {
    if (initialDraft) setDraft(initialDraft);
  }, [initialDraft]);

  // Edit on a failed send puts its text back here. Whatever is typed already stays after it.
  const { restore, consumeRestore } = outbox;
  useEffect(() => {
    if (!restore || restore.conversationId !== conversationId || restore.replyTo !== (replyTo ?? null)) return;
    setDraft((current) => (current.trim() ? `${restore.body}\n${current}` : restore.body));
    consumeRestore();
    textareaRef.current?.focus();
  }, [restore, conversationId, replyTo, consumeRestore]);

  const typingText = typingLabel(typists);

  // Tell the others I'm typing: at most every 3s, and stop after 5s of quiet
  const typing = useRef<{ at: number; timer?: number }>({ at: 0 });
  const signalTyping = (active: boolean) => {
    if (!onTyping) return;
    window.clearTimeout(typing.current.timer);
    if (!active) {
      if (typing.current.at) onTyping(false);
      typing.current.at = 0;
      return;
    }
    if (Date.now() - typing.current.at > 3000) {
      typing.current.at = Date.now();
      onTyping(replyTo ?? null);
    }
    typing.current.timer = window.setTimeout(() => signalTyping(false), 5000);
  };
  const stopTyping = useRef(signalTyping);
  stopTyping.current = signalTyping;
  useEffect(() => () => stopTyping.current(false), []);

  // Grow the textarea with its content, up to a limit
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    el.style.overflowY = el.scrollHeight > 160 ? "auto" : "hidden";
  }, [draft]);

  // Keyboards only: on a phone, focusing would throw the keyboard up over the thread
  useEffect(() => {
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) textareaRef.current?.focus();
  }, [autoFocus]);

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    signalTyping(false);
    const alsoEmail = new FormData(formRef.current ?? undefined).get("alsoEmail") === "1";
    // The box clears now: the text is in the outbox until the server has it
    outbox.send({ conversationId, actionPath: location.pathname, body, replyTo: replyTo ?? null, alsoEmail });
    setDraft("");
  };

  return (
    <form
      ref={formRef}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className={innerClassName}>
        {typingText && (
          <p className="mb-2 flex items-center gap-2 px-1 text-xs text-muted" aria-live="polite">
            <span className="flex gap-0.5" aria-hidden>
              {[0, 150, 300].map((delay) => (
                <span key={delay} className="size-1.5 animate-bounce rounded-full bg-subtle" style={{ animationDelay: `${delay}ms` }} />
              ))}
            </span>
            {typingText}
          </p>
        )}
        {extra}
        <div className="flex items-end gap-2">
          <label htmlFor={id} className="sr-only">
            {replyTo != null ? "Reply" : "Message"}
          </label>
          <textarea
            ref={textareaRef}
            id={id}
            name="body"
            rows={1}
            maxLength={MAX_LENGTH}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              signalTyping(e.target.value.trim().length > 0);
            }}
            onKeyDown={(e) => {
              // Enter sends on a keyboard; on phones the return key adds a line
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={placeholder}
            className="block min-h-11 w-full resize-none rounded-2xl border border-field bg-surface px-4 py-2.5 text-[16px] text-ink placeholder:text-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-card transition hover:bg-primary-hover disabled:opacity-40"
          >
            <PaperPlaneRight size={20} weight="fill" />
          </button>
        </div>
      </div>
    </form>
  );
}

// A send from the outbox, shaped like a message until it's on the server
function outgoingMessage(item: OutboxItem, meId: string): Shown {
  return {
    id: item.clientId,
    clientId: item.clientId,
    senderId: meId,
    senderName: "",
    senderIsCoach: false,
    body: item.body,
    createdAt: item.createdAt,
    viaEmail: false,
    emailedTo: null,
    emailError: null,
    fullEmail: null,
    announcement: null,
    eventNotice: null,
    taskNotice: null,
    deleted: false,
    reactions: [],
    thread: null,
    pending: true,
    outbox: item,
  };
}

// A send that didn't reach the server: its text stays here until it's sent, or Edit takes it back to the box
function FailedSend({ item }: { item: OutboxItem }) {
  const outbox = useOutbox();
  return (
    <div className="mt-1 flex max-w-[85%] flex-col items-end gap-1.5 px-1 text-xs text-danger sm:max-w-[70%]">
      <p className="text-right">{failureText(item)}</p>
      <div className="flex gap-2">
        {item.failure !== "rejected" && (
          <Button size="sm" variant="secondary" onClick={() => outbox.retry(item.clientId)}>
            <ArrowClockwise size={16} weight="bold" />
            Retry
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => outbox.edit(item.clientId)}>
          <PencilSimple size={16} weight="bold" />
          Edit
        </Button>
      </div>
    </div>
  );
}

// Coach: the message is in the thread, but its email didn't go out. Retry emails it
// again only; posting the text again would send it twice in the app.
function EmailPin({ message }: { message: ThreadMessageView }) {
  const submit = useSubmit();
  const retrying = useFetchers().some(
    (f) => f.state !== "idle" && f.formData?.get("_action") === "retryEmail" && f.formData.get("messageId") === message.id
  );
  return (
    <div className="mt-1 flex max-w-[85%] flex-wrap items-center justify-end gap-x-2 gap-y-1 px-1 text-xs text-danger sm:max-w-[70%]">
      <EnvelopeSimple size={14} weight="fill" aria-hidden />
      <span>{retrying ? "Sending the email again…" : `Email didn't go out${message.emailError ? `: ${message.emailError}` : ""}`}</span>
      {!retrying && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            submit({ _action: "retryEmail", messageId: message.id }, { method: "post", navigate: false, fetcherKey: `retry-email-${message.id}` })
          }
        >
          Retry email
        </Button>
      )}
    </div>
  );
}

// Reactions show the moment they're tapped, before the server answers
function usePendingReactions() {
  const toggles = useFetchers()
    .filter((f) => f.state !== "idle" && f.formData?.get("_action") === "react")
    .map((f) => ({ messageId: String(f.formData!.get("messageId")), emoji: String(f.formData!.get("emoji")) }));

  const apply = <T extends ThreadMessageView>(m: T): T => {
    const mine = toggles.filter((t) => t.messageId === m.id);
    if (mine.length === 0) return m;
    let reactions = [...(m.reactions ?? [])];
    for (const { emoji } of mine) {
      const existing = reactions.find((r) => r.emoji === emoji);
      if (existing?.mine) {
        reactions = reactions
          .map((r) => (r.emoji === emoji ? { ...r, mine: false, count: r.count - 1, names: r.names.filter((n) => n !== "You") } : r))
          .filter((r) => r.count > 0);
      } else if (existing) {
        reactions = reactions.map((r) => (r.emoji === emoji ? { ...r, mine: true, count: r.count + 1, names: [...r.names, "You"] } : r));
      } else {
        reactions.push({ emoji, count: 1, mine: true, names: ["You"] });
      }
    }
    return { ...m, reactions };
  };

  return { apply };
}

// A deleted message turns into its placeholder (or goes) the moment Delete is tapped
function usePendingDeletes() {
  const ids = new Set(
    useFetchers()
      .filter((f) => f.state !== "idle" && f.formData?.get("_action") === "delete")
      .map((f) => String(f.formData!.get("messageId")))
  );
  const apply = <T extends ThreadMessageView>(m: T): T =>
    ids.has(m.id) ? { ...m, deleted: true, body: "", reactions: [], emailedTo: null } : m;
  return { apply };
}

export type AckSummaryView = { announcementId: string; total: number; names: string[] };

// Staff, under an announcement that asked for "Got it": who has so far
function AckLine({ summary, href }: { summary: AckSummaryView; href: string }) {
  const { names, total } = summary;
  const shown = names.slice(0, 3).join(", ");
  const more = names.length > 3 ? ` and ${names.length - 3} more` : "";
  return (
    <Link to={href} className="mt-1 flex max-w-[85%] items-center gap-1 px-1 text-xs text-muted hover:text-ink sm:max-w-[70%]">
      <CheckCircle size={14} weight={names.length ? "fill" : "regular"} className={cx("shrink-0", names.length > 0 && "text-success")} />
      <span className="truncate">
        Got it {names.length} of {total}
        {names.length > 0 && ` · ${shown}${more}`}
      </span>
    </Link>
  );
}

// Your own messages: one check once it's sent, two once someone has read it
function Ticks({ read }: { read: boolean }) {
  return read ? (
    <Checks size={14} weight="bold" className="text-primary" aria-label="Read" />
  ) : (
    <Check size={13} weight="bold" aria-label="Sent" />
  );
}

// Under a tapped message, like Telegram: when the other person read it, or
// who in the group has, and when. Everyone in the conversation can see it.
function ReadInfo({ kind, readers }: { kind: ReadReceipts["kind"]; readers: MessageReader[] }) {
  const [open, setOpen] = useState(readers.length <= 5);
  const pill = "mt-1.5 flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs text-muted shadow-overlay ring-1 ring-line";

  if (kind === "direct") {
    const reader = readers[0];
    return (
      <p className={pill}>
        {reader ? <Checks size={14} weight="bold" className="text-primary" /> : <Check size={14} weight="bold" />}
        {reader ? (reader.at ? `Read ${formatReadTime(reader.at)}` : "Read") : "Not read yet"}
      </p>
    );
  }
  if (readers.length === 0) {
    return (
      <p className={pill}>
        <Check size={14} weight="bold" /> Not seen yet
      </p>
    );
  }
  return (
    <div className="mt-1.5 w-64 max-w-[85vw] overflow-hidden rounded-xl bg-surface text-sm shadow-overlay ring-1 ring-line">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 px-3 py-2 text-xs font-semibold text-muted hover:bg-surface-2 pointer-coarse:min-h-11"
      >
        <Checks size={14} weight="bold" className="text-primary" />
        Seen by {readers.length}
        <CaretDown size={12} weight="bold" className={cx("ml-auto transition", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="max-h-56 overflow-y-auto border-t border-line py-1">
          {readers.map((r) => (
            <li key={r.userId} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
              <span className="truncate text-ink">{r.name}</span>
              <span className="shrink-0 text-xs text-subtle">{r.at ? formatReadTime(r.at) : "Read"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
