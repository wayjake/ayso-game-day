import { Link } from "react-router";
import { CaretRight, ListChecks } from "@phosphor-icons/react";
import { cx } from "~/components/ui";
import { dueLabel } from "~/utils/tasks";
import { todayISO } from "~/utils/dates";
import type { TaskNotice } from "~/utils/task-notice";

// The tasks a reminder listed, as they were when it went out. Each one links to
// the task (parents see their to do list, coaches see the task's page). No checkbox:
// the task is checked off on its own page, like everywhere else.

export function TaskNoticeCard({ notice, href, align }: { notice: TaskNotice; href?: (taskId: string) => string | null; align: "start" | "end" }) {
  const today = todayISO();
  return (
    <div className={cx("mt-1 w-full max-w-xs overflow-hidden rounded-xl bg-surface ring-1 ring-line", align === "end" ? "ml-auto" : "")}>
      <p className="flex items-center gap-1.5 border-b border-line px-3 py-2 text-xs font-bold uppercase tracking-wider text-muted">
        <ListChecks size={14} weight="bold" aria-hidden />
        To do
      </p>
      <ul className="divide-y divide-line">
        {notice.items.map((item) => {
          const due = dueLabel(item.dueDate, today);
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{item.title}</span>
                {(item.kidNames.length > 0 || due) && (
                  <span className={cx("block truncate text-xs", due?.overdue ? "text-danger" : "text-muted")}>
                    {[item.kidNames.length > 0 ? item.kidNames.join(", ") : null, due?.text].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              {href?.(item.taskId) && <CaretRight size={16} className="shrink-0 text-subtle" aria-hidden />}
            </>
          );
          const to = href?.(item.taskId);
          return (
            <li key={item.taskId}>
              {to ? (
                <Link to={to} className="flex min-h-11 items-center gap-2 px-3 py-2 hover:bg-surface-2">
                  {body}
                </Link>
              ) : (
                <div className="flex min-h-11 items-center gap-2 px-3 py-2">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {notice.more > 0 && <p className="border-t border-line px-3 py-2 text-xs text-muted">…and {notice.more} more</p>}
    </div>
  );
}
