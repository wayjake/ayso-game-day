import type { Route } from "./+types/team.messages.thread";
import { useEffect, useState } from "react";
import { Form, Link, data, redirect, useLocation, useSearchParams } from "react-router";
import { db, guardians, players, teams, users } from "~/db";
import { teamKindOf, teamWords } from "~/utils/team-words";
import { timedRoute } from "~/utils/log.server";
import { useTeamWords } from "~/hooks/useTeamWords";
import { and, eq } from "drizzle-orm";
import { getUser } from "~/utils/auth.server";
import {
  type FamilyDelivery,
  familyDelivery,
  familyLabels,
  getConversationAccess,
  getReplies,
  getThread,
  groupSubtitle,
  groupTitle,
  deleteMessage,
  postMessage,
  toggleReaction,
  markUnread,
  clientIdFrom,
  resendCoachEmail,
} from "~/utils/messages.server";
import { sendAction } from "~/utils/send-action";
import { familyNotesView, handleNoteAction } from "~/utils/announcements.server";
import { listFamilies } from "~/utils/parent-invites.server";
import { findFamily, getFamilyContext, getTeamChatContext } from "~/utils/family-context.server";
import { FamilyContext, TeamChatContext } from "~/components/FamilyContext";
import { MessageThread } from "~/components/MessageThread";
import { conversationChannel, isRealtimeConfigured } from "~/utils/realtime.server";
import { FamilyNotes } from "~/components/FamilyNotes";
import { EmailToggle } from "~/components/EmailToggle";
import { taskDraftFor } from "~/utils/tasks.server";
import { getReadReceipts, markConversationRead } from "~/utils/read-receipts.server";
import { groupView, handleGroupAction } from "~/utils/groups.server";
import { GroupPanel, type GroupInfo } from "~/components/GroupPanel";
import { channelView, handleChannelAction } from "~/utils/channels.server";
import { ChannelPanel } from "~/components/ChannelPanel";
import type { ChannelInfo } from "~/utils/channels";
import { Button, cx } from "~/components/ui";
import { ArrowLeft, EnvelopeSimple, Info, NotePencil, SidebarSimple, UsersThree } from "@phosphor-icons/react";
import { navMotion } from "~/utils/nav-motion";
import { ackSummaries } from "~/utils/announcements.server";
import { teamIdFromCode } from "~/utils/team-access.server";
import { parseId } from "~/utils/ids";
import { teamPath } from "~/utils/team-path";

async function access(request: Request, teamId: string, conversationId: string | null) {
  const user = await getUser(request);
  const found = await getConversationAccess(conversationId, user.id);
  if (!found || found.viewer !== "coach" || found.conversation.teamId !== teamId) {
    throw new Response("Conversation not found", { status: 404 });
  }
  return { user, conversation: found.conversation, canPost: found.canPost, canReply: found.canReply };
}

export const loader = timedRoute("loader.team.thread", loaderBody);

async function loaderBody({ request, params }: Route.LoaderArgs) {
  const { user, conversation } = await access(request, (await teamIdFromCode(params.teamCode)), parseId(params.conversationId));
  const messages = await getThread(conversation.id, user.id);
  const threadParam = new URL(request.url).searchParams.get("thread");
  const thread = threadParam ? await getReplies(conversation.id, parseId(threadParam), user.id) : null;
  // Everything is on screen or summed up under its thread, so all of it counts as read
  await markConversationRead(conversation, user.id);

  const [team] = await db.select({ kind: teams.kind }).from(teams).where(eq(teams.id, conversation.teamId)).limit(1);
  const w = teamWords(teamKindOf(team?.kind));
  let title = "Team chat";
  let subtitle = `Every coach and ${w.family} on the app can see this`;
  let familyEmail: string | null = null;
  let delivery: FamilyDelivery = { email: null, pushReady: false };
  let group: GroupInfo | null = null;
  let channel: ChannelInfo | null = null;

  if (conversation.kind === "channel") {
    channel = await channelView(conversation, { id: user.id, side: "coach" });
    title = `# ${channel.name}`;
    subtitle = channel.topic ? `${channel.summary} · ${channel.topic}` : channel.summary;
  }

  if (conversation.kind === "group") {
    group = await groupView(conversation, user.id);
    title = groupTitle(group.name, group.members, user.id);
    subtitle = `${groupSubtitle(group.members)} · only they can see it`;
  }

  if (conversation.kind === "direct") {
    const parent = conversation.parentUserId
      ? (await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, conversation.parentUserId)).limit(1))[0]
      : undefined;
    familyEmail = conversation.familyEmail ?? parent?.email.toLowerCase() ?? null;
    const label = familyEmail ? (await familyLabels(conversation.teamId, [familyEmail])).get(familyEmail) : undefined;
    const kids = conversation.parentUserId
      ? (
          await db
            .select({ name: players.name })
            .from(guardians)
            .innerJoin(players, eq(guardians.playerId, players.id))
            .where(and(eq(guardians.userId, conversation.parentUserId), eq(guardians.teamId, conversation.teamId)))
        ).map((k) => k.name.split(" ")[0])
      : [];
    const kidNames = w.kind === "adult" ? "Player" : (kids.length ? kids : label?.kids ?? []).join(" & ") || "Family";
    delivery = await familyDelivery(conversation);
    title = parent?.name || label?.names[0] || (w.kind === "adult" ? label?.kids[0] : undefined) || parent?.email || familyEmail || w.Family;
    // One-to-one: no other staff member, the team owner included, can read it
    subtitle = `${kidNames} · ${kids.length ? `private: only you and this ${w.family}` : "by email, not on the app yet · only you see this"}`;
  }

  // The pane beside the thread on wide screens. Loaded on every poll along
  // with the thread, so RSVPs and announcement states stay current too.
  const family =
    conversation.kind === "direct"
      ? findFamily(await listFamilies(request, conversation.teamId), { email: familyEmail, parentUserId: conversation.parentUserId })
      : null;
  const context = family ? await getFamilyContext(conversation.teamId, family, familyEmail ?? family.email) : null;
  const teamContext = conversation.kind === "team" ? await getTeamChatContext(conversation.teamId) : null;

  // "Message" on the Tasks page: start the box with what this family still has to do
  const draft =
    new URL(request.url).searchParams.get("draft") === "tasks" && familyEmail
      ? await taskDraftFor(request, conversation.teamId, familyEmail, Boolean(conversation.parentUserId))
      : null;

  // Under each announcement that asked for "Got it": who has
  const ackIds = [...messages, ...(thread ? [thread.root] : [])].filter((m) => m.announcement?.ask === "ack").map((m) => m.id);
  const acks = await ackSummaries(conversation.teamId, ackIds);

  return data({
    me: user.id,
    receipts: await getReadReceipts(conversation),
    teamId: conversation.teamId,
    acks,
    context,
    teamContext,
    title,
    subtitle,
    group,
    channel,
    kind: conversation.kind,
    messages,
    thread,
    realtime: isRealtimeConfigured()
      ? { channel: conversationChannel(conversation), name: user.name || user.email.split("@")[0] }
      : null,
    conversationId: conversation.id,
    familyEmail,
    delivery,
    notes: familyEmail ? await familyNotesView(conversation.teamId, familyEmail) : [],
    draft,
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { user, conversation, canPost, canReply } = await access(request, (await teamIdFromCode(params.teamCode)), parseId(params.conversationId));
  const formData = await request.formData();
  const intent = formData.get("_action");

  const channeled = await handleChannelAction(formData, conversation, { id: user.id, side: "coach" });
  if (channeled) {
    if ("left" in channeled) return redirect(teamPath(params.teamCode, "messages"));
    return data(channeled, { status: "error" in channeled ? 400 : 200 });
  }

  const notes = await handleNoteAction(formData, conversation.teamId, user.id);
  if (notes) return data(notes);

  const grouped = await handleGroupAction(formData, conversation, user);
  if (grouped) {
    if ("left" in grouped) return redirect(teamPath(params.teamCode, "messages"));
    return data(grouped, { status: "error" in grouped ? 400 : 200 });
  }

  // Back to the list, since opening the thread would read it again
  if (intent === "markUnread") {
    await markUnread(conversation.id, user.id);
    const filter = new URL(request.url).searchParams.get("filter");
    return redirect(teamPath(params.teamCode, `messages${filter ? `?filter=${encodeURIComponent(filter)}` : ""}`));
  }
  // An archived channel is read only
  if (!canReply && (intent === "react" || intent === "send" || intent === "retryEmail")) return data({ error: "This channel is archived" }, { status: 403 });
  if (intent === "react") {
    await toggleReaction(conversation, user, parseId(formData.get("messageId")), String(formData.get("emoji") ?? ""));
    return data({ ok: true });
  }
  if (intent === "delete") {
    const deleted = await deleteMessage(conversation, user.id, parseId(formData.get("messageId")));
    return deleted ? data({ ok: true }) : data({ error: "That message can't be deleted" }, { status: 400 });
  }
  // Emails a message again after its email didn't go out (the message itself is already in the thread)
  if (intent === "retryEmail") {
    const sent = await resendCoachEmail(conversation, parseId(formData.get("messageId")), user);
    if (!sent) return data({ error: "That email can't be sent again" }, { status: 400 });
    return data({ ok: true, emailError: sent.sent ? null : sent.error ?? "Email failed" });
  }
  if (intent !== "send") return data({ error: "Unknown action" }, { status: 400 });
  const replyTo = parseId(formData.get("replyTo"));
  if (!replyTo && !canPost) return data({ error: "You can't post here" }, { status: 403 });
  const message = await postMessage(conversation, user, String(formData.get("body") ?? ""), {
    email: formData.get("alsoEmail") === "1",
    replyTo,
    clientId: clientIdFrom(formData.get("clientId")),
  });
  if (!message) return data({ error: "Write a message first" }, { status: 400 });
  // A failed email is pinned to its message (emailError), not reported as a failed send: the text did go out
  return data({ ok: true, id: message.id, clientId: message.clientId });
}

// A send that fails before it reaches the server comes back as data the outbox can retry
export async function clientAction({ request, serverAction }: Route.ClientActionArgs) {
  return sendAction(request, serverAction);
}

export function meta({ data }: Route.MetaArgs) {
  return [{ title: `${data?.title ?? "Messages"} - BenchTalk` }];
}

export default function CoachThread({ loaderData, params }: Route.ComponentProps) {
  const {
    me, title, subtitle, kind, messages, thread, realtime, familyEmail, delivery, notes, conversationId, context, teamContext, teamId, draft, acks, group,
    receipts, channel,
  } = loaderData;
  const w = useTeamWords();
  // The draft is in the box now; drop it from the URL so a reload doesn't bring it back
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (!searchParams.has("draft")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("draft");
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }, [searchParams, setSearchParams]);
  const [showNotes, setShowNotes] = useState(false);
  const [showPeople, setShowPeople] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const location = useLocation();
  const hasDetails = Boolean(context || teamContext || group || channel);

  return (
    // Phones: a page of its own, as before. lg: fills the pane beside the list. xl: plus the family details.
    <div className="mx-auto w-full max-w-2xl px-safe lg:flex lg:min-h-0 lg:max-w-none lg:flex-1 lg:p-0">
      <div className="lg:flex lg:min-w-0 lg:flex-1 lg:flex-col">
        <div className="sticky top-[var(--status-strip)] z-20 bleed-x border-b border-line bg-canvas/95 px-safe py-3 backdrop-blur sm:mx-0 sm:px-0 lg:static lg:mx-0 lg:shrink-0 lg:bg-surface lg:px-6">
          <div className="flex items-center gap-3">
            <Link
              to={teamPath(params.teamCode, `messages${location.search}`)}
              {...navMotion("back")}
              className="tap -ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink lg:hidden"
              aria-label="All messages"
            >
              <ArrowLeft size={20} weight="bold" />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-semibold leading-tight lg:text-lg">{title}</h1>
              <p className="truncate text-xs text-muted">{subtitle}</p>
            </div>
            <Form method="post">
              <input type="hidden" name="_action" value="markUnread" />
              <Button type="submit" size="sm" variant="ghost" title="Mark unread: keep it in your list as unread until you open it again">
                <EnvelopeSimple size={16} weight="bold" />
                <span className="hidden sm:inline">Mark unread</span>
                <span className="sr-only sm:hidden">Mark unread</span>
              </Button>
            </Form>
            {kind === "direct" && (
              <>
                {familyEmail && (
                  // Notes live in the details pane on wide screens
                  <Button
                    size="sm"
                    variant={showNotes ? "secondary" : "ghost"}
                    onClick={() => setShowNotes((v) => !v)}
                    aria-expanded={showNotes}
                    aria-controls="thread-notes"
                    className={cx(showDetails && hasDetails && "xl:hidden")}
                  >
                    <NotePencil size={16} />
                    <span className="hidden sm:inline">Notes</span>
                    {notes.length > 0 && <span className="tabular text-muted">{notes.length}</span>}
                  </Button>
                )}
              </>
            )}
            {group && (
              // The member list lives in the details pane on wide screens
              <Button
                size="sm"
                variant={showPeople ? "secondary" : "ghost"}
                onClick={() => setShowPeople((v) => !v)}
                aria-expanded={showPeople}
                aria-controls="group-people"
                className={cx(showDetails && "xl:hidden")}
              >
                <UsersThree size={16} />
                <span className="hidden sm:inline">People</span>
                <span className="tabular text-muted">{group.members.length}</span>
              </Button>
            )}
            {channel && (
              // What it's for and who's in it; in the details pane on wide screens
              <Button
                size="sm"
                variant={showPeople ? "secondary" : "ghost"}
                onClick={() => setShowPeople((v) => !v)}
                aria-expanded={showPeople}
                aria-controls="channel-about"
                className={cx(showDetails && "xl:hidden")}
              >
                <Info size={16} />
                <span className="hidden sm:inline">About</span>
              </Button>
            )}
            {hasDetails && (
              <span className="hidden xl:block">
              <Button
                size="icon-sm"
                variant={showDetails ? "secondary" : "ghost"}
                onClick={() => {
                  setShowDetails((v) => !v);
                  setShowNotes(false);
                  setShowPeople(false);
                }}
                aria-pressed={showDetails}
                title={showDetails ? "Hide details" : "Show details"}
              >
                <SidebarSimple size={18} mirrored />
                <span className="sr-only">{showDetails ? "Hide details" : "Show details"}</span>
              </Button>
              </span>
            )}
          </div>
          {showPeople && group && (
            <div id="group-people" className={cx("mt-3 max-h-[60dvh] overflow-y-auto rounded-xl bg-surface p-3 ring-1 ring-line", showDetails && "xl:hidden")}>
              <GroupPanel group={group} meId={me} />
            </div>
          )}
          {showPeople && channel && (
            <div id="channel-about" className={cx("mt-3 max-h-[60dvh] overflow-y-auto rounded-xl bg-surface p-3 ring-1 ring-line", showDetails && "xl:hidden")}>
              <ChannelPanel channel={channel} meId={me} />
            </div>
          )}
          {showNotes && familyEmail && (
            <div id="thread-notes" className="mt-3 max-h-[50dvh] overflow-y-auto rounded-xl bg-surface p-3 ring-1 ring-line">
              <FamilyNotes notes={notes} familyEmail={familyEmail} meId={me} />
            </div>
          )}
        </div>
        <MessageThread
          layout="pane"
          conversationId={conversationId}
          messages={messages}
          thread={thread}
          realtime={realtime}
          meId={me}
          receipts={receipts}
          canDelete={kind === "direct"}
          emptyText={
            kind === "team"
              ? `No messages yet. Post something for every ${w.family} on the team.`
              : kind === "group"
                ? "No messages yet. Only the people in this group see what's written here."
                : channel
                  ? `No messages yet. ${channel.topic ?? "Start the conversation."}`
                  : "No messages yet."
          }
          placeholder={
            kind === "team"
              ? `Message every ${w.family} on the app`
              : kind === "group"
                ? "Message the group"
                : channel
                  ? `Message #${channel.name}`
                  : `Message this ${w.family}`
          }
          readOnly={channel?.archived ? "This channel is archived. Unarchive it from About to post again." : null}
          widthClass="max-w-2xl"
          initialDraft={draft}
          showEmailDetails
          acks={acks}
          ackHref={(announcementId) => teamPath(params.teamCode, `announcements/${announcementId}`)}
          eventHref={(n) => teamPath(params.teamCode, `rsvps/${n.eventType}/${n.eventId}`)}
          taskHref={(id) => teamPath(params.teamCode, `tasks/${id}`)}
          composerExtra={
            delivery.email ? (
              <EmailToggle email={delivery.email} pushReady={delivery.pushReady} conversationId={conversationId} />
            ) : null
          }
        />
      </div>

      {hasDetails && showDetails && (
        <aside
          aria-label={kind === "team" ? "About the team chat" : kind === "group" ? "People in this group" : channel ? "About this channel" : `About this ${w.family}`}
          className="hidden min-h-0 w-[320px] shrink-0 overflow-y-auto border-l border-line bg-surface xl:block"
        >
          {context && <FamilyContext family={context} teamCode={params.teamCode} meId={me} showNotes={!showNotes} />}
          {teamContext && <TeamChatContext context={teamContext} teamCode={params.teamCode} />}
          {group && <GroupPanel group={group} meId={me} className="p-4" />}
          {channel && <ChannelPanel channel={channel} meId={me} className="p-4" />}
        </aside>
      )}
    </div>
  );
}
