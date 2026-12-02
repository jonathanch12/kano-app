import { initials, visibleAssignees } from "@/lib/assignees";
import type { AssigneeRef } from "@/lib/types";

export interface AssigneeAvatarStackProps {
  assignees: AssigneeRef[];
}

/** Compact overlapping stack of up to 3 assignee avatars plus an overflow chip. */
export function AssigneeAvatarStack({ assignees }: AssigneeAvatarStackProps) {
  if (assignees.length === 0) {
    return null;
  }

  const { shown, overflow } = visibleAssignees(assignees);

  return (
    <ul className="mt-2 flex items-center -space-x-2 flex-nowrap shrink-0">
      {shown.map((assignee) => (
        <li key={assignee.user_id}>
          <span
            role="img"
            aria-label={assignee.name}
            title={assignee.name}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-label-teal-bg text-label-teal-fg ring-2 ring-surface text-xs font-medium"
          >
            {initials(assignee.name)}
          </span>
        </li>
      ))}
      {overflow > 0 ? (
        <li>
          <span
            aria-label={`${overflow} more assignees`}
            className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-sunken text-ink-muted ring-2 ring-surface px-1.5 text-xs font-medium"
          >
            +{overflow}
          </span>
        </li>
      ) : null}
    </ul>
  );
}
