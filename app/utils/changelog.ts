// What's new, newest first. Add a release here when preview ships to main.
// Written for coaches and families, not developers.

export type ChangeKind = "new" | "improved" | "fixed";

export type Release = {
  date: string; // YYYY-MM-DD
  title: string;
  summary: string;
  changes: { kind: ChangeKind; text: string }[];
};

export const releases: Release[] = [
  {
    date: "2026-12-04",
    title: "Announcements reach every family",
    summary: "An announcement to the whole team now goes out to everyone, and one that didn't send can be sent again.",
    changes: [
      { kind: "fixed", text: "Coaches: an announcement to a big team could leave some families without the email when too many went out at once. BenchTalk now spaces them out and tries again." },
      { kind: "new", text: "Coaches: if an announcement's email didn't go out to some families, Send again sends it to just them." },
      { kind: "improved", text: "Coaches: the tracker says \"Didn't send\" for an email that never left, and keeps \"Bounced\" for one a family's mailbox turned away." },
    ],
  },
  {
    date: "2026-12-04",
    title: "Links you can tap",
    summary: "A link in a message opens when you tap it.",
    changes: [
      { kind: "new", text: "Everyone: web addresses and email addresses in messages are links. Paste or type one as usual; it opens in your browser, and an email address starts a new email." },
      { kind: "improved", text: "Everyone: a link to a BenchTalk page opens right in the app, so you stay signed in." },
    ],
  },
  {
    date: "2026-12-02",
    title: "Pages that recover",
    summary: "When a page hits a problem, it says so and lets you try again, instead of going blank.",
    changes: [
      { kind: "improved", text: "Everyone: a page that can't load shows a Try again button and a way back to your schedule or team, instead of a blank error screen." },
    ],
  },
  {
    date: "2026-12-02",
    title: "Messages that don't get lost",
    summary: "A message stays on screen while it sends, and if it can't go you can retry it or edit it.",
    changes: [
      { kind: "improved", text: "Everyone: a message stays in the thread while it sends and doesn't blink when it's saved." },
      { kind: "new", text: "Everyone: if a message can't be sent because there's no connection, it stays in the thread with Retry and Edit. Edit puts the text back in the box, with Send by email ticked again if it was on." },
      { kind: "new", text: "Coaches: if a message's email doesn't go out, the message says so and has a Retry email button. Retrying only sends the email, so the message isn't posted twice." },
      { kind: "fixed", text: "Everyone: a message that couldn't be sent is still there after a reload, so you don't lose what you typed." },
    ],
  },
  {
    date: "2026-12-02",
    title: "Faster first load",
    summary: "The first page you open after the app has been quiet for a while loads sooner.",
    changes: [
      { kind: "improved", text: "Everyone: opening BenchTalk after a quiet spell no longer waits as long for the first page, so Messages and the rest show up sooner." },
    ],
  },
  {
    date: "2026-12-01",
    title: "Clearer coach invites",
    summary: "An old invite link says it was replaced, and the coach can send a new one in one tap.",
    changes: [
      { kind: "improved", text: "Families and staff: if an older invite link is opened after a newer one was sent, the page says it was replaced and to use the latest email, instead of saying it was cancelled." },
      { kind: "improved", text: "Coaches: an expired invite on Families shows Send new link, with a line saying why. Resend says it makes a new link and stops the old one." },
    ],
  },
  {
    date: "2026-12-01",
    title: "Files on tournaments",
    summary: "Keep a tournament's rules, schedule and maps with the tournament, instead of in email.",
    changes: [
      { kind: "new", text: "Coaches: each tournament has a Files card to add photos or PDFs (such as the rules), open them and remove them. Deleting a tournament removes its files too." },
    ],
  },
  {
    date: "2026-12-01",
    title: "Answer reminders in the app",
    summary: "A reminder about a game or practice links straight to it, so the answer is one tap.",
    changes: [
      { kind: "new", text: "Families: a reminder links to the event in the app, where Yes, No or Maybe is one tap. Families not on the app sign in first." },
    ],
  },
  {
    date: "2026-12-01",
    title: "Remind families about open tasks",
    summary: "Round up what each family still has to do and message them, with the list right in the thread.",
    changes: [
      { kind: "new", text: "Coaches: Remind on the Tasks page messages each family who has a task still open. Edit the words, pick the app, email or both, and send a test to yourself first." },
      { kind: "new", text: "Families get a card in their thread with the coach that lists what's still open. Tap a task on the card to open it on your To do list." },
      { kind: "improved", text: "The reminder email lists each open task with a link to your To do list. The link works without signing in." },
    ],
  },
  {
    date: "2026-12-01",
    title: "Remind the families who haven't answered",
    summary: "Nudge the people still waiting on a game or practice, by notification, email or both.",
    changes: [
      { kind: "new", text: "Coaches: Remind on an event's \"No reply yet\" list opens a message you can edit before it goes. Pick who to remind, the app, email or both, and send a test to yourself first." },
      { kind: "improved", text: "Replies to a reminder email come back to your thread with that family, the same as other messages." },
    ],
  },
  {
    date: "2026-12-01",
    title: "Adult teams, the last words",
    summary: "The rest of an adult team's screens say players, not families.",
    changes: [
      { kind: "improved", text: "Coaches of adult teams: Contacts shows each player's own email as Player, and guest players' details talk about the player, not their family." },
      { kind: "improved", text: "Coaches of adult teams: Edit family isn't offered any more. Each player is edited on their own page." },
      { kind: "improved", text: "The feed and group chats now say \"people on the team\", which reads right on both kinds of team." },
    ],
  },
  {
    date: "2026-11-30",
    title: "Coaching an adult team",
    summary: "A coach's screens on an adult team talk about players, not families.",
    changes: [
      { kind: "improved", text: "Coaches of adult teams: Messages, Finances, Invoices, Tasks, Schedule, the event page, Jobs, Announcements, Settings and Help now say players where they said families, and a player's own email where they said parent email." },
      { kind: "improved", text: "Coaches of adult teams: new tasks no longer offer \"Once per family\", since no two players share an email, and the invoice and receipt editors' Insert buttons say Player and First name." },
      { kind: "improved", text: "Coaches: notification settings now say \"families and players\", so they read right whichever kind of team you coach." },
      { kind: "fixed", text: "Coaches: a reminder to one family or player now reads \"who hasn't answered\"." },
    ],
  },
  {
    date: "2026-11-30",
    title: "Adult teams talk about players",
    summary: "On an adult team, players see words for themselves and their teammates, not families.",
    changes: [
      { kind: "improved", text: "Adult teams: Messages, New message and group chats list teammates by name under Players, and To do, Settings and the sign-up-for-a-job notification talk about you and other players instead of families." },
      { kind: "improved", text: "Coaches of adult teams: a player's private thread is labelled Player, and a player's email reply in the team chat is signed with their name." },
    ],
  },
  {
    date: "2026-11-30",
    title: "Import an adult roster with emails",
    summary: "On an adult team, Import roster brings in each player's own email too.",
    changes: [
      { kind: "improved", text: "Coaches of adult teams: Import roster now picks up each player's email and phone along with their name and number, and you can fix the email before importing. Players sign in with it. A player who already has an email keeps it, and any email that's invalid or shared by two players is left off and listed for you when the import finishes." },
      { kind: "fixed", text: "Coaches: Import roster stopped reading files for every team. It works again, and PDF rosters now import too." },
    ],
  },
  {
    date: "2026-11-30",
    title: "Adult teams",
    summary: "Start an adult team, where every player gets the app themselves.",
    changes: [
      { kind: "new", text: "Coaches: when you sign up or add a team, pick a youth team (kids play, families get the app) or an adult team (players get the app themselves). You can change it in Settings until you add players." },
      { kind: "new", text: "Adult teams: Add player takes the player's own email and phone and an emergency contact, invites go to the player, and the app says \"you\" instead of naming a kid." },
      { kind: "improved", text: "Coaches: signup is now three short steps: you, your team, and its details. League region and team number are tucked under League details, and adult teams have a division instead of an age group." },
    ],
  },
  {
    date: "2026-11-30",
    title: "Unread instead of Needs reply",
    summary: "A family's message shows as unread until you open it, not as something you have to answer.",
    changes: [
      { kind: "improved", text: "Coaches: Messages no longer flags threads \"Needs reply\". New messages are unread until you open them, so a thumbs up doesn't wait on an answer. The Inbox tab and the team overview count unread conversations." },
      { kind: "new", text: "Coaches: Mark unread, at the top of any conversation, keeps it unread in your list until you open it again. Nobody else sees it, and the family's message still shows as read." },
    ],
  },
  {
    date: "2026-11-30",
    title: "One parent on the app is enough",
    summary: "A family counts as on the app once any of its parents is.",
    changes: [
      { kind: "fixed", text: "Coaches: the team chat's \"families on the app\" count, its Not on the app list and the team overview counted each parent's email as its own family, so a second parent who hadn't joined showed the whole family as missing. They now count each family once, and a family is on the app when any parent is, like on the Families page." },
    ],
  },
  {
    date: "2026-11-30",
    title: "A front door for everyone",
    summary: "Start free now asks who you are, so coaches, families, players and clubs each land in the right place.",
    changes: [
      { kind: "new", text: "Get started: pick \"I coach or manage a team\", \"I'm a parent or player\" or \"I run a league or club\" and go straight to the right page." },
      { kind: "new", text: "Parents and players who arrive without an invite now see Join your team: ask your coach for the invite link, or get a sign-in link sent to the email your coach has." },
      { kind: "new", text: "Leagues and clubs can tell us about themselves on the new For leagues and clubs page, linked from the bottom of the home page." },
    ],
  },
  {
    date: "2026-11-30",
    title: "A tidier home page",
    summary: "The home page now looks like the app you sign in to.",
    changes: [
      { kind: "improved", text: "The examples on the home page match the app: games in plum and practices in teal, messages and the inbox as they really look, and easier-to-read text." },
    ],
  },
  {
    date: "2026-11-30",
    title: "Schedule notices show the event",
    summary: "A cancelled or changed game or practice in the team chat now comes with a card for the event.",
    changes: [
      { kind: "improved", text: "Under each schedule notice in the team chat is a card for the game or practice: crossed out when it's cancelled, marked Back on when it's restored, and for a change, the old time, place or arrival time crossed out next to the new one. Tap it to open the event." },
      { kind: "improved", text: "Coaches: cancelling or restoring a practice posts just your message in the team chat. The notification title isn't repeated there." },
    ],
  },
  {
    date: "2026-11-30",
    title: "Schedule notices in the team chat",
    summary: "When you notify families about a changed, cancelled or restored game or practice, it's posted in the team chat too.",
    changes: [
      { kind: "improved", text: "Coaches: ticking Notify families on a game or practice change, or when cancelling or restoring a practice, now also posts the notice in the team chat from you. Families without notifications on see it there, and everyone can reply under it." },
    ],
  },
  {
    date: "2026-11-29",
    title: "Guest players from Families",
    summary: "Mark a player as a guest, with their last day, right where you add or edit their family.",
    changes: [
      { kind: "improved", text: "Coaches: Add family and Edit family now list each picked player with \"is a guest\" and a last day, the same choice as on the player's own page. Save and invite sets it first, so the invite stops working after the last day." },
    ],
  },
  {
    date: "2026-11-29",
    title: "Get paid with Zelle",
    summary: "Families can pay with Zelle as well as Venmo, and the team can list as many Venmo and Zelle accounts as it uses.",
    changes: [
      { kind: "new", text: "Coaches: under How families pay on Finances, add a Zelle email or phone, a Venmo username, or several of each. Remove any you stop using." },
      { kind: "new", text: "Families see every way to pay on their Finances and their pay link. For Zelle, they get the account, the amount and the memo to copy into their bank's app." },
      { kind: "new", text: "Forward your bank's \"You received money with Zelle\" emails, like you do Venmo's, and each payment shows up under Payments to confirm, ready to record. Each account's page walks through the Gmail filter. It's built for Wells Fargo; other banks' emails may work too, marked to check." },
      { kind: "improved", text: "A payment whose note doesn't say who it's from is now matched to a family when the payer's name is a parent's, for Venmo and Zelle alike. You still check it before you record it." },
      { kind: "improved", text: "Zelle is a payment method when you record a payment by hand, or when a family says they sent one." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Invoices say what could come back",
    summary: "When an expense is refundable, each family's invoice shows how much of their share could be refunded.",
    changes: [
      { kind: "improved", text: "Families: a share of a refundable expense, like a tournament entry with a referee deposit, now says how much of it could come back, like \"$40.00 refundable*\". A note under the invoice adds it up and says it isn't guaranteed." },
      { kind: "improved", text: "It's on the invoice email, the pay link, the family's Finances, and on Invoices for coaches before and after sending. Change how much of an expense is refundable and its invoices follow." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Buttons look clickable",
    summary: "On a computer, the pointer turns into a hand over every button again.",
    changes: [
      { kind: "fixed", text: "Smaller buttons, like Not a team payment on Finances, now show the hand pointer when you hover over them, like links do." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Guest players",
    summary: "Bring a player in for a week or a tournament: their family is in on everything until the last day, then the team leaves their app.",
    changes: [
      { kind: "new", text: "Coaches: tick Guest player when adding or editing a player and pick their last day. It starts on this Sunday." },
      { kind: "new", text: "A guest's family gets every message, announcement and photo like any family. Their schedule, RSVPs and calendar stop at the last day, and the invite email says how long they're with the team." },
      { kind: "new", text: "The day after, the guest moves to Past guests on the Roster and their family no longer sees the team. Pick a new last day to bring them back, or use End guest access now if they leave early." },
      { kind: "new", text: "Guests can share an expense when you tick them. They start unticked, and Everyone leaves them as they are. What they owe can still be invoiced and paid after they've gone." },
    ],
  },
  {
    date: "2026-11-28",
    title: "You choose when families hear about a change",
    summary: "Editing a game or practice only notifies families when you tick Notify families, and their schedule shows exactly what changed.",
    changes: [
      { kind: "improved", text: "Coaches: editing a game or practice no longer sends a notification by itself. Tick Notify families about this change when it matters, and leave it off for small fixes." },
      { kind: "new", text: "When you notify, families see a Changed tag on the event, with the old date, time, place or arrival time crossed out next to the new one." },
      { kind: "improved", text: "The notification says just what changed, old and new, like \"Sat, Dec 5: now 10:00 AM, at Field 4 (was 9:00 AM, at Field 3).\"" },
    ],
  },
  {
    date: "2026-11-28",
    title: "Arrival times",
    summary: "Tell families how early to get to games and practices, and give games notes families can see.",
    changes: [
      { kind: "new", text: "Coaches: set how early families should arrive for games and for practices in Settings → Arrival times. Nothing is set until you choose." },
      { kind: "new", text: "Any game or practice can have its own arrival time, or none. Changing the team setting later updates the ones still on the team default and leaves the rest alone." },
      { kind: "new", text: "Families see \"Arrive by 8:15 AM\" on their schedule, and synced calendars get a separate Arrive event before the game or practice, which keeps its own start time." },
      { kind: "new", text: "Games now have Notes for families, shown on their schedule and in calendars. The game's existing notes are now Coach notes, still seen only by staff." },
    ],
  },
  {
    date: "2026-11-28",
    title: "A quieter Schedule page",
    summary: "The Finances card on the family Schedule only shows up when you owe something.",
    changes: [
      { kind: "improved", text: "Families who are all paid up no longer see a Finances card at the top of their Schedule. It appears when there's a balance to pay, and Finances is always one tap away in the tab bar." },
    ],
  },
  {
    date: "2026-11-28",
    title: "A snugger tab bar on iPhone",
    summary: "The family app's tab bar sits at the bottom of the screen like an iPhone app's own.",
    changes: [
      { kind: "fixed", text: "On iPhones without a Home button, the tab bar's icons and labels sit lower, just above the home indicator, instead of floating high with a gap underneath." },
      { kind: "improved", text: "The tab bar has a little room on each side, so Schedule and Settings don't touch the edges of the screen." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Home Screen from Chrome on iPhone",
    summary: "The invite email and the install steps now say you can add BenchTalk to an iPhone's Home Screen from Chrome as well as Safari.",
    changes: [
      { kind: "fixed", text: "The parent invite email, the add-to-Home-Screen sheet and the notifications card no longer say iPhone families must use Safari: Chrome works too." },
      { kind: "fixed", text: "In the app on an iPhone's Home Screen, the strip behind the clock and battery is solid white instead of blurred." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Games and practices in color",
    summary: "Games are plum and practices teal, so you can tell them apart at a glance.",
    changes: [
      { kind: "improved", text: "On every schedule a game has a solid plum date and a practice a pale teal one. On the family schedule each card has an edge and label in the same color." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Games stand out on the schedule",
    summary: "Game and practice dates look different at a glance, and emails match the app.",
    changes: [
      { kind: "improved", text: "On every schedule, a game's date is a dark tile and a practice's a light one, so Saturday's game is the first thing you see. Tournaments get an outlined tile." },
      { kind: "improved", text: "Emails from BenchTalk (invoices, receipts, invites, announcements and staff alerts) use the app's own blue button and text colors." },
      { kind: "improved", text: "A button you can't use yet is grey, instead of a faded blue that still looked tappable." },
      { kind: "improved", text: "Maybe and Can't go answers are shown in grey rather than amber and red: a family that can't make it has done what was asked. Families who haven't answered are what's highlighted now." },
      { kind: "improved", text: "Family schedule cards drop the colored edge; the date tile already says whether it's a game or a practice." },
    ],
  },
  {
    date: "2026-11-28",
    title: "A tidier schedule for families",
    summary: "Once you've answered for an event, its Going / Maybe / Can't go buttons fold away, and each event card is easier to tell apart.",
    changes: [
      { kind: "improved", text: "Families: once every kid on an event has an answer, the buttons fold into one line, like \"Charles · Going\", with Change to answer again." },
      { kind: "improved", text: "If the other parent or a coach answered for your kid, the schedule says who, so it's clear nothing was picked for you." },
      { kind: "improved", text: "Each game and practice card has a colored edge (blue for games, green for practices) and a white footer, so it's clear where one event ends and the next begins." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Tournaments",
    summary: "Put a tournament's games together as one event, so a weekend shows up as a weekend.",
    changes: [
      { kind: "new", text: "Coaches: Add tournament on the Schedule, with its days, where it is and notes for families. Add its games from the tournament's page, or pick the tournament when you edit a game; each game keeps its own time, RSVPs and jobs." },
      { kind: "new", text: "Families see the tournament as one card above its games, and each game says which tournament it's part of." },
      { kind: "improved", text: "In synced calendars a tournament is one all-day event across its days that doesn't mark you busy, while its games block their own times." },
    ],
  },
  {
    date: "2026-11-28",
    title: "Jobs on games and practices",
    summary: "Snacks, setting up the goals, bringing the tent: add the jobs an event needs, and families sign up from their schedule.",
    changes: [
      { kind: "new", text: "Coaches: open a game or practice from the Schedule and add jobs like snacks or setting up the goals, with when (before, during or after), how many people, and whether families sign up themselves or you assign them." },
      { kind: "new", text: "Families see every job and who has it on their schedule, tap I'll do it to take an open spot, and Can't do it to give theirs back (you get a notification when they do)." },
      { kind: "new", text: "Remind the people on a job, or ask families to sign up for open spots, with one tap." },
      { kind: "new", text: "Jobs by family, for staff only, shows what each family has done and signed up for this season." },
    ],
  },
  {
    date: "2026-11-27",
    title: "Add your family",
    summary: "Families can add another parent or guardian themselves, and remove one, from Settings.",
    changes: [
      { kind: "new", text: "Families: under Your family in Settings, add another parent or guardian with their name and email. They're linked to the same kids and get an email invite to join BenchTalk. No need to ask the coach." },
      { kind: "new", text: "Families can send a new invite to someone who hasn't joined yet, or remove someone they added. Coaches can still make the same changes from Families." },
    ],
  },
  {
    date: "2026-11-27",
    title: "Channels",
    summary: "Named, lasting places to talk about one thing, like tournament travel or snacks, alongside the team chat.",
    changes: [
      { kind: "new", text: "Coaches: make a channel from Messages (the # button, or New channel). Pick who's in it: everyone on the team, staff only, all staff plus the families you choose, or private, where only the people you pick can see it, other staff included." },
      { kind: "new", text: "Turn on \"Only staff post\" for an updates channel: families can still react and reply in a thread, but only staff start new messages." },
      { kind: "new", text: "Staff who can see a channel can rename it, say what it's for, change who's in it, or archive it when the season's done. Archived channels are read only and can be brought back." },
      { kind: "improved", text: "Messages now lists Channels (the team chat first) above your direct messages and group chats. Group chats are still there for quick, one-off conversations." },
    ],
  },
  {
    date: "2026-11-27",
    title: "Know when families join",
    summary: "Get a heads-up when a family signs up for BenchTalk, with how many are on the app so far.",
    changes: [
      { kind: "new", text: "Coaches: when a family accepts their invite and joins BenchTalk, you get a notification saying who joined the team, which kids they're linked to, and how many families are on the app now. Turn it off, or get it by email too, under Notifications on your Account page." },
    ],
  },
  {
    date: "2026-11-27",
    title: "Paid up means paid up",
    summary: "Families who've paid in full no longer see \"I sent a payment\".",
    changes: [
      { kind: "fixed", text: "Families: \"I sent a payment\" showed even after your payment was recorded and you owed nothing. It now shows only while there's something left to pay beyond what you've already told the coach you sent." },
    ],
  },
  {
    date: "2026-11-27",
    title: "Payment receipts",
    summary: "Families get a receipt by email once you record their payment, and you choose which payment alerts reach you.",
    changes: [
      { kind: "new", text: "Coaches: when you record a Venmo payment from Payments to confirm, the family gets a receipt by email with what arrived and what's left to pay." },
      { kind: "new", text: "Recording a payment by hand, or confirming one a family told you about, has an \"Email the family a receipt\" box. Missed it? Send the receipt any time from the family's history or Recent activity, and see when it last went out." },
      { kind: "new", text: "Write the receipt email yourself on the Invoices page, previewed with your latest payment." },
      { kind: "new", text: "Choose which payment alerts you get, as notifications and as email: Venmo payments to record, families saying they paid, and payments someone else on staff recorded. Find them under Notifications on your Account page." },
    ],
  },
  {
    date: "2026-11-27",
    title: "Venmo payments, matched for you",
    summary: "Forward Venmo's payment emails to the team, and each payment shows up matched to its family, ready to record with one tap.",
    changes: [
      { kind: "new", text: "Coaches: set up Match payments automatically under Finances → Venmo. Your inbox forwards Venmo's \"paid you\" emails to the team's own address, and each payment shows up under Payments to confirm, matched by the invoice number or ref code in the Venmo note. Check it and tap Record it." },
      { kind: "new", text: "When a note doesn't say who paid, pick the family once, and the next payment from that person is matched to them." },
      { kind: "improved", text: "A Venmo payment and the family's own \"I sent a payment\" for the same amount count once: recording one confirms the other." },
      { kind: "fixed", text: "The Pay on Venmo button filled in the note with plus signs instead of spaces." },
    ],
  },
  {
    date: "2026-11-27",
    title: "Your invoice email, your words",
    summary: "Write the invoice email yourself, see exactly what each family will get, and pick who it goes to.",
    changes: [
      { kind: "new", text: "Coaches: edit the invoice email on the Invoices page. Drop in each family's name, their kids' names, the line items, what they owe and the pay button, and the same email goes to everyone with their own details filled in." },
      { kind: "new", text: "Preview the email for any family before you send it, with their real amounts." },
      { kind: "new", text: "Tick which families get an invoice this time. The rest stay ready for the next send. Families with no parent email on file are flagged." },
      { kind: "improved", text: "Finances is simpler: funds are gone for now. It tracks what families owe, what staff fronted, and refunds due back to families." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Cover a fee yourself",
    summary: "Pay part of an expense so families don't, and log card payments as credit card.",
    changes: [
      { kind: "new", text: "Coaches: Cover part of the cost on an expense, like a card fee you'd rather eat. Take it from money the team owes you, or put in new money. Families' shares come out lower to match." },
      { kind: "new", text: "Credit card is now a payment type when you record a payment, a payout or a refund." },
    ],
  },
  {
    date: "2026-11-26",
    title: "What's owed, before you invoice",
    summary: "Finances shows what families owe as soon as you add an expense, and whether the team is ahead or behind.",
    changes: [
      { kind: "improved", text: "Coaches: Still owed, Owed to the team and each person's balance now count shares you haven't invoiced yet, marked \"not invoiced\", instead of showing $0 or Settled." },
      { kind: "improved", text: "Team balance replaces Team holds: money held less what the team owes staff who fronted payments and families due a refund. Pay a tournament yourself and it shows the team below zero until families pay." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Fees, receipts and one family at a time",
    summary: "Record a card fee with what you paid, keep the receipt with the expense, and send one family their invoice from their page.",
    changes: [
      { kind: "new", text: "Coaches: when you pay a tournament by card, note the service fee. It counts toward what the expense really cost, and before anything's invoiced you can raise the total so families cover it in their share." },
      { kind: "new", text: "Keep the tournament's receipt or invoice with the expense, as a photo or PDF. Only staff can see them." },
      { kind: "new", text: "Send one family their invoice from their page, see their invoices there, copy their pay link or email it again." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Which part comes back",
    summary: "A refundable expense now says how much of it can come back, like the referee deposit.",
    changes: [
      { kind: "improved", text: "Coaches: when an expense is refundable, say how much of it can come back. Its card reads \"$400 refundable\" instead of marking the whole thing." },
      { kind: "improved", text: "Families see which part of their share can come back, and that it's shared out when the coach settles up." },
      { kind: "fixed", text: "Signing in no longer gets stuck going round in circles for people who were signed in before this week's update." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Private links",
    summary: "Links to your team, messages and games no longer give anything away, and you'll need to sign in once.",
    changes: [
      { kind: "improved", text: "Team links now use a short code, like /dashboard/team/k7xm2pq, and every message, game and player has a private id that can't be guessed. Links no longer show how many teams or messages there are." },
      { kind: "improved", text: "Everyone signs in again once after this update (families can use the email sign-in link or code as before). Links in older emails and notifications, and bookmarks to team pages, won't open: start from the app instead." },
      { kind: "improved", text: "If you subscribed to your calendar link, your games and practices show up fresh once; nothing else changes." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Expenses on the schedule",
    summary: "Link an expense to the games it's for, and everyone sees what each game costs.",
    changes: [
      { kind: "new", text: "Coaches: pick the games an expense is for, like every game of a tournament. Its cost shows on those games in your schedule." },
      { kind: "new", text: "Families see their share on each of those games in their schedule." },
      { kind: "new", text: "Match RSVPs: when picking who shares an expense, one tap leaves off anyone whose family said they can't make any of its games." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Settle up",
    summary: "When a tournament or trip is done, settle up and everyone pays exactly their share of what it really cost.",
    changes: [
      { kind: "new", text: "Coaches: Settle up on an expense splits what the team really paid, less any deposit or refund that came back, by share. You see what each family gets back (or owes) before you confirm, and it goes on their next invoice." },
      { kind: "new", text: "A refund that arrives after you've settled up is shared the same way on the next invoice, so there's nothing to redo." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Pay without signing in",
    summary: "Families get their invoice by email, with a link to pay on Venmo. No account needed.",
    changes: [
      { kind: "new", text: "Sending invoices emails each family theirs, from your address, with a link to see what they owe and pay on Venmo, no sign-in needed. Replies come back to you." },
      { kind: "new", text: "Coaches: copy any family's pay link from a sent invoice to text it to them." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Expenses, shares and invoices",
    summary: "Add an expense once, pick who shares it, and send each family one invoice for everything they owe.",
    changes: [
      { kind: "new", text: "Coaches: an expense can split a total into full and half shares, rounded up to the dollar if you like, or give each person their own amount, like a merch order. Change who shares it any time; nothing reaches families until you send invoices." },
      { kind: "new", text: "Send invoices puts every new share on one invoice per family, covering all their kids. Brothers and sisters land on the same invoice. Once sent, an invoice never changes: anything later goes on the next one, and you can see which invoices are paid." },
      { kind: "new", text: "Someone joining late pays the same share as everyone else, worked out on the first invoice." },
      { kind: "new", text: "Families see each invoice and their share of every expense, with one amount to pay for all their kids." },
      { kind: "improved", text: "Clearer words throughout: an expense, your share, paid out, collected and refunds." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Finances, Families and Tasks get their own tabs",
    summary: "Everything about money is now called Finances, and it sits in the tab bar for coaches and families alike.",
    changes: [
      { kind: "improved", text: "Coaches: Families, Tasks and Finances are tabs of their own instead of buttons on the Roster page. Payments waiting for you to confirm show as a count on Finances, and tasks waiting on you on Tasks. On a phone the tab row slides sideways, with a dot at the edge when a tab off screen has something waiting." },
      { kind: "new", text: "Families: new To do and Finances tabs. To do holds everything the coaches asked for, with a count of what's still open; the Schedule page links to it while anything is." },
      { kind: "improved", text: "Money is now called Finances everywhere." },
    ],
  },
  {
    date: "2026-11-26",
    title: "Team money",
    summary: "Track what families and staff owe for ref fees, tournaments and travel, and let families pay you on Venmo.",
    changes: [
      { kind: "new", text: "Coaches: Money, from the Roster page. Charge ref fees, a tournament or the hotel to everyone or just some people, as an amount each or a total split evenly to the cent. See who's paid, who still owes, and what's been passed on to the hotel or the league." },
      { kind: "new", text: "Families see what they owe, what they've paid and anything coming back to them. Pay opens Venmo with the amount and a note already filled in, and \"I sent a payment\" tells the coach, who confirms it once it arrives." },
      { kind: "new", text: "Sponsor gifts and donations go into a team fund that can cover anyone's share. Add a savings fund too, and choose whether families can see each fund's balance." },
      { kind: "new", text: "Paid for something yourself? Record it as fronted and the team owes you until you're paid back. Refundable charges, like a hotel deposit, can give money back to families." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Messages loads in its own shape",
    summary: "On a computer, the outline you see while Messages loads now looks like Messages.",
    changes: [
      { kind: "fixed", text: "Opening the Messages tab on a computer shows the conversation list on the left and the new message panel beside it while it loads, instead of a single list that then jumped into place." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Snappier tabs",
    summary: "Tapping a tab answers straight away, and the help button has moved up next to the bell.",
    changes: [
      { kind: "improved", text: "Tap a tab and the next page turns into view right away, with an outline of what's coming that fills in as it loads, so you're never left wondering whether the tap worked." },
      { kind: "improved", text: "The ? help button for coaches now sits in the top bar, next to the notifications bell, so on a phone it no longer takes up a line under the team name." },
    ],
  },
  {
    date: "2026-11-25",
    title: "All your teams in one place",
    summary: "Archive teams and invite staff to several teams at once, from your account.",
    changes: [
      { kind: "improved", text: "Your account lists every team you're on. Archive the ones whose season is over, or bring them back, without opening each team." },
      { kind: "improved", text: "Invite a coach, assistant coach or team manager to several of your teams at once from your account. A team's own Settings now invites to just that team." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Archive past teams",
    summary: "Put away a team when its season is over, without losing anything.",
    changes: [
      { kind: "new", text: "Archive a team from its Settings page when the season's over. It drops out of the team switcher and your team list for everyone on its staff." },
      { kind: "new", text: "Archived teams are still one click away under All teams > Archived teams, with everything kept: open one any time, or bring it back." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Games and practices in your calendar",
    summary: "Add your team's schedule to your iPhone or Google Calendar once, and it keeps itself up to date.",
    changes: [
      { kind: "new", text: "Tap Add to your calendar on the schedule, then iPhone or Mac, or Google Calendar. Every game and practice shows up there, for all your players' teams (and, for coaches, every team you coach)." },
      { kind: "new", text: "New games, time changes and cancellations reach your calendar on their own. Apple Calendar usually picks them up within a few hours and Google within a day, so BenchTalk still notifies you when something moves." },
      { kind: "new", text: "Your calendar link is private to you. If you shared it by mistake, Reset link stops the old one working." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Announcements side by side",
    summary: "On a computer, announcements open beside their list, the same way messages do.",
    changes: [
      { kind: "improved", text: "On a computer, the announcements list stays on the left and the one you open, or a new one you're writing, fills the rest of the screen, just like the Inbox." },
      { kind: "fixed", text: "The Inbox and Announcements switch is split evenly, so the one you're on fills its half." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Cancel a practice your way",
    summary: "When you cancel or restore a practice, you choose whether families hear about it, and see exactly what they'll get.",
    changes: [
      { kind: "improved", text: "Cancelling or restoring a practice asks first, and lets you choose whether to notify families. If you don't, it just shows as cancelled on the schedule." },
      { kind: "new", text: "Edit the notification's title and message before it goes out, with a preview of how it looks on a phone, and see how many parents will get it." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Your account, one tap away",
    summary: "A round avatar with your initials at the top of the app opens your account, and coaches can now choose which notifications they get.",
    changes: [
      { kind: "new", text: "Your initials, in a colour all your own, sit at the top right of every page in place of the little log-out icon. Tap them for your account settings, or to log out." },
      { kind: "new", text: "Coaches have an Account page with your name, notifications and email address in one place. They apply to every team you're on, so they're no longer under each team's Settings." },
      { kind: "new", text: "Coaches get the notifications bell at the top of the app, and on a phone BenchTalk offers to turn notifications on, just like it does for families." },
      { kind: "improved", text: "Choose which kinds of notifications you get, like chat messages, reactions or players dropping out, even before you've turned them on for a device." },
      { kind: "improved", text: "Coaches who are also parents can switch to the family view from the avatar menu, and see the coach-only notification kinds there too." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Delete a message",
    summary: "Sent something to the wrong family, or said it wrong? Delete it from a private chat.",
    changes: [
      { kind: "new", text: "In a private chat, tap one of your own messages and choose Delete. It's removed for both of you; if people replied to it, their replies stay." },
      { kind: "new", text: "Before you delete, BenchTalk tells you if the message was also emailed, since the email can't be taken back, and that a notification they already got may still show it." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Lighter player photos",
    summary: "Player photos load faster and look sharper, and videos in the feed show their first frame until you press play.",
    changes: [
      { kind: "improved", text: "A new player photo is cropped to a square and shrunk on your phone or computer before it uploads, so rosters and lineups load faster and the photo looks sharp at every size." },
      { kind: "improved", text: "iPhone photos (HEIC) can be used as player photos." },
      { kind: "improved", text: "Videos in the feed show their first frame until you press play, and nothing of the video downloads before then." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Full-width top bar",
    summary: "On a big screen, the bar along the top of the coach pages now runs the whole width of the window.",
    changes: [
      { kind: "improved", text: "On wide screens, the BenchTalk bar, team name and tabs stretch edge to edge, lining up with Messages instead of floating in the middle." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Read receipts",
    summary: "See when your messages have been read, and who in a group has seen them.",
    changes: [
      { kind: "new", text: "Your messages show one check once they're sent and two once they've been read." },
      { kind: "new", text: "Tap a message in a private chat to see when it was read, like \"Read today at 11:15 AM\"." },
      { kind: "new", text: "In a group or the team chat, tap any message to see who has seen it and when. Everyone in the chat can see this." },
      { kind: "improved", text: "A message only counts as read once you've actually looked at it, not while BenchTalk is open in a tab you aren't looking at." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Follows your text size",
    summary: "BenchTalk on iPhone and iPad now follows your Text Size setting, and forms are easier to see.",
    changes: [
      { kind: "improved", text: "On iPhone and iPad, text follows the size you've picked in Settings, from smaller to the largest accessibility sizes, and pages reflow to fit." },
      { kind: "improved", text: "Text boxes and checkboxes have clearer edges, so empty ones are easy to spot." },
      { kind: "improved", text: "The smallest labels, like positions on the lineup field, are larger, and email addresses, phone numbers, map links and photo arrows are easier to tap." },
      { kind: "new", text: "BenchTalk on iPad opens with its logo instead of a blank screen, in either orientation." },
      { kind: "fixed", text: "The team overview no longer runs off the side of a phone screen." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Easier to tap",
    summary: "Buttons, checkboxes and links are easier to hit on a phone, and BenchTalk fills the screen sideways.",
    changes: [
      { kind: "improved", text: "On phones, buttons and checkboxes are bigger targets, and small icons like back arrows and close buttons respond to a tap anywhere near them." },
      { kind: "improved", text: "Turn your phone sideways and BenchTalk fills the screen, keeping clear of the notch." },
      { kind: "improved", text: "Times, hints and other small grey text are darker and easier to read." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Group chats",
    summary: "Message several families at once, or start a group with other parents, for carpools, snacks or anything else.",
    changes: [
      { kind: "new", text: "Start a group chat from New message: pick several families, coaches or team managers and give it a name if you like. Pick just one family and it's your private message with them, as before." },
      { kind: "new", text: "Families can start groups too, with other families or with staff, from the New button in Messages." },
      { kind: "new", text: "Only the people in a group can see it. A group of parents stays between them, unless they add a coach." },
      { kind: "new", text: "Whoever starts a group can rename it and add or remove people, and anyone can leave. Families not on BenchTalk yet can be added, and they see the whole conversation once they join." },
      { kind: "improved", text: "\"Send a test\" notification now tells you whether it really went out, and where your phone or computer settings might be hiding notifications." },
      { kind: "fixed", text: "Notifications that had stopped arriving on some devices start working again on their own." },
    ],
  },
  {
    date: "2026-11-25",
    title: "A proper start on iPhone",
    summary: "The app opens to the BenchTalk logo instead of a blank screen.",
    changes: [
      { kind: "improved", text: "On iPhone, BenchTalk opens with its logo while it loads, instead of a blank screen. Remove BenchTalk from your Home Screen and add it again to get it." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Tasks for families",
    summary: "Ask families to pay a fee, sign a form or anything else, and see at a glance who has done it.",
    changes: [
      { kind: "new", text: "Tasks: give families something to do, like paying the uniform fee or signing the code of conduct, for the whole team or just some players. Find it under Roster > Tasks." },
      { kind: "new", text: "See every player and every task in one grid, grouped by family, and open any task for who has and hasn't done it." },
      { kind: "new", text: "Families check tasks off in the app. Families who aren't on BenchTalk yet get a link that works without signing in." },
      { kind: "new", text: "Confirm a task yourself, for example once a payment arrives, one family at a time or several at once. A task can count as done only once a coach confirms it, and can count once per family so brothers and sisters share it." },
      { kind: "new", text: "Message a family from Tasks with what they still have to do already written for you, ready to edit and send." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Private messages, and an app that feels like an app",
    summary: "Messages with a coach are now between the two of you, announcements to everyone go in the team chat, and the app moves like a phone app.",
    changes: [
      { kind: "improved", text: "Direct messages are one-to-one. A family's message to a coach, assistant coach or team manager is seen by that person only, not the rest of the staff." },
      { kind: "new", text: "Families can message any coach, assistant coach or team manager on their own, with each person's role shown next to their name." },
      { kind: "improved", text: "An announcement to every family is posted in the team chat, and replies, even ones sent by email, go under it there. An announcement to a few families stays private, with replies only the sender sees." },
      { kind: "new", text: "See who tapped \"Got it\" on an announcement, by name, in the tracker and right under the announcement in Messages." },
      { kind: "improved", text: "On iPhone, the top bar now reaches behind the notch, screens slide in and out, sheets drag away like a native app's, and you can pull down to refresh." },
      { kind: "improved", text: "Tapping no longer flashes grey or zooms into text boxes, and buttons and tabs respond the moment you touch them." },
    ],
  },
  {
    date: "2026-11-25",
    title: "Families with more than one parent",
    summary: "Every parent and guardian of a player now lives in one family, and inviting them takes one click.",
    changes: [
      { kind: "new", text: "Edit every parent or guardian of a family on one page. Add a second parent, update emails and phones, and pick the players once for everyone." },
      { kind: "new", text: "Make a parent an assistant coach or team manager straight from their family. If they aren't on BenchTalk yet, they get a coach invite, and accepting it links them to their kids too." },
      { kind: "new", text: "\"Add and invite\" saves a new family and sends their invites in one step." },
      { kind: "improved", text: "The Families list shows one row per family, with a line for each parent's status, role and invite." },
      { kind: "improved", text: "Invite emails now explain what BenchTalk is, name the team and its coaches, and show how to add BenchTalk to an iPhone or Android home screen." },
      { kind: "improved", text: "Removing a parent, or changing their email, cancels any coach invite still waiting for them." },
      { kind: "fixed", text: "Filters on the announcement tracker wrap on phones instead of running off the screen, and the Schedule page always shows both Schedule game and Add practice." },
    ],
  },
  {
    date: "2026-11-24",
    title: "Team feed and staff roles",
    summary: "Share photos and videos with the team, and give your helpers the right title.",
    changes: [
      { kind: "new", text: "A team photo and video feed. Coaches and parents can post, like and comment, and only people on the team can see it." },
      { kind: "new", text: "Staff roles: coach, assistant coach and team manager. Each person's role shows next to their messages, and the team owner picks it when inviting them." },
      { kind: "improved", text: "Videos in the feed play without opening the post, and an open post keeps up with new likes and comments even on a spotty connection." },
      { kind: "fixed", text: "Only signed-in coaches on the team can upload player photos and team logos." },
    ],
  },
  {
    date: "2026-11-24",
    title: "Hello, BenchTalk",
    summary: "AYSO Game Day is now BenchTalk, with live chat and a new home for every message.",
    changes: [
      { kind: "new", text: "AYSO Game Day is now BenchTalk, with a new look and home page." },
      { kind: "new", text: "Team chat updates live, with typing indicators." },
      { kind: "new", text: "React to any message, or reply to it in a thread." },
      { kind: "new", text: "Choose which notifications you get: chat, replies, reactions and more. Team announcements and schedule changes always come through." },
      { kind: "new", text: "Team emails come from an address for your team, and families' replies land back in their thread." },
      { kind: "improved", text: "On a computer, Messages shows your conversations, the open thread and the family's details side by side." },
      { kind: "improved", text: "The team overview starts with what needs you, followed by the next two weeks with RSVPs." },
      { kind: "improved", text: "Click a family to see their RSVPs, how they answered announcements, and your notes, without leaving the Families list." },
      { kind: "fixed", text: "A message in a family's thread is only emailed to them when you tick \"Send by email\"." },
    ],
  },
];
