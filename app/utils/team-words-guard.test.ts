// Adult teams (docs/roadmap.md, Phase 2) call families "players", so shared
// components must take their words from teamWords() (team-words.ts) rather than
// writing "family" in place. Existing components still do; they move over one
// feature at a time. This test is a ratchet: a component may not say "famil"
// more often than it does today, and a new component may not say it at all.
// When you move a component onto teamWords(), lower its number (or drop it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const APP = join(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".test.ts") ? [path] : [];
  });
}

// How often each component said "famil" (any case) on 2026-11-30
const ALLOWED: Record<string, number> = {
  "components/AccountMenu.tsx": 2,
  "components/AccountSettings.tsx": 2,
  "components/ArriveSelect.tsx": 2,
  "components/ChannelPanel.tsx": 1,
  "components/ConversationList.tsx": 2,
  "components/EmailToggle.tsx": 2,
  "components/EventJobs.tsx": 19,
  "components/EventNoticeCard.tsx": 1,
  "components/FamilyContext.tsx": 35,
  "components/FamilyMembers.tsx": 12,
  "components/FamilyNotes.tsx": 10,
  "components/FamilyTodo.tsx": 8,
  "components/GameFormFields.tsx": 18,
  "components/GroupPanel.tsx": 1,
  "components/GuestFields.tsx": 9,
  "components/InstallSheet.tsx": 2,
  "components/MessageThread.tsx": 3,
  "components/NotificationsMenu.tsx": 3,
  "components/NotifyCategories.tsx": 2,
  "components/NotifyChangeBox.tsx": 4,
  "components/NotifyPrompt.tsx": 3,
  "components/PayOptions.tsx": 2,
  "components/PeoplePicker.tsx": 8,
  "components/PracticeFormFields.tsx": 2,
  "components/PushToggle.tsx": 2,
  "components/RsvpButtons.tsx": 1,
  "components/StaffBadge.tsx": 2,
  "components/TabTransition.tsx": 2,
  "components/Tour.tsx": 7,
  "components/TournamentFormFields.tsx": 1,
  "components/feed/FeedTimeline.tsx": 2,
  "components/feed/PostDetail.tsx": 1,
  "components/money.tsx": 6,
  "components/tasks.tsx": 15,
};

test("shared components don't add new hard-coded family wording", () => {
  const over = sourceFiles(join(APP, "components")).flatMap((path) => {
    const name = relative(APP, path);
    // A team word looked up by name (`w.family`, `words.Families`) is the fix, not the problem
    const source = readFileSync(path, "utf8").replace(/\.(?:family|families|Family|Families)\b/g, "");
    const count = (source.match(/famil/gi) ?? []).length;
    return count > (ALLOWED[name] ?? 0) ? [`${name}: ${count} (allowed ${ALLOWED[name] ?? 0})`] : [];
  });
  assert.deepEqual(over, [], "Take the word from teamWords(kind) in utils/team-words.ts instead of writing \"family\"");
});
