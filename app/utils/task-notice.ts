// A task reminder posted in a family's thread carries the tasks it listed as
// they were then, so the message shows a card for them: a snapshot, not a
// lookup, so an old card keeps its list when a task is later finished or
// removed. Only what families already see goes in it: never a task's coach
// note. Pure and unit tested (task-notice.test.ts).

export type TaskNoticeItem = {
  taskId: string;
  title: string;
  /** YYYY-MM-DD, or null for no due date */
  dueDate: string | null;
  /** First names of the kids it's for, when it isn't all of them; empty otherwise */
  kidNames: string[];
};

export type TaskNotice = {
  items: TaskNoticeItem[];
  /** Tasks left off the card because it's full */
  more: number;
};

export const MAX_TASK_NOTICE_ITEMS = 30;

export function serializeTaskNotice(notice: TaskNotice) {
  return JSON.stringify(notice);
}

/** Reads a stored card, or null if it isn't one (most messages have none) */
export function parseTaskNotice(raw: string | null | undefined): TaskNotice | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || !Array.isArray((v as { items?: unknown }).items)) return null;
  const { items, more } = v as { items: unknown[]; more?: unknown };
  const parsed: TaskNoticeItem[] = [];
  for (const item of items.slice(0, MAX_TASK_NOTICE_ITEMS)) {
    if (!item || typeof item !== "object") return null;
    const i = item as Record<string, unknown>;
    if (typeof i.taskId !== "string" || typeof i.title !== "string") return null;
    parsed.push({
      taskId: i.taskId,
      title: i.title,
      dueDate: typeof i.dueDate === "string" ? i.dueDate : null,
      kidNames: Array.isArray(i.kidNames) ? i.kidNames.filter((n): n is string => typeof n === "string") : [],
    });
  }
  const extra = typeof more === "number" && more > 0 ? Math.floor(more) : 0;
  return { items: parsed, more: extra + Math.max(0, items.length - parsed.length) };
}
