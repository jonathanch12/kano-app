import type { AssigneeRef, Column, Member } from "./types";

export const MAX_ASSIGNEES = 10;
export const MAX_AVATARS = 3;

/** Extract user IDs from a card's assignees in order. */
export function assigneeIds(card: { assignees: readonly AssigneeRef[] }): string[] {
  return card.assignees.map((a) => a.user_id);
}

/** Return true when two ID lists contain the same set of IDs (order and repeats ignored). */
export function sameIdSet(a: readonly string[], b: readonly string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) {
    return false;
  }
  for (const id of setA) {
    if (!setB.has(id)) {
      return false;
    }
  }
  return true;
}

/** Filter board members to those eligible for card assignment (all except guests). */
export function assigneeOptions(members: readonly Member[]): Member[] {
  return members.filter((m) => m.role !== "guest");
}

/** Toggle a user ID in the selected assignee list, enforcing MAX_ASSIGNEES and uniqueness. */
export function toggleAssignee(selected: readonly string[], id: string): string[] {
  if (selected.includes(id)) {
    return selected.filter((item) => item !== id);
  }
  if (selected.length >= MAX_ASSIGNEES) {
    return [...selected];
  }
  return [...selected, id];
}

/** Slice assignees to at most `max` visible items and report the overflow count. */
export function visibleAssignees(
  list: readonly AssigneeRef[],
  max = MAX_AVATARS
): { shown: AssigneeRef[]; overflow: number } {
  const limit = Math.max(0, max);
  const shown = list.slice(0, limit);
  const overflow = Math.max(0, list.length - limit);
  return { shown, overflow };
}

/** Compute up to two uppercase initials from a user's name, or "?" when blank. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "?";
  }
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
}

/** Remove `userId` from a single card's assignees, returning the same reference if absent. */
export function removeAssigneeFromCard<T extends { assignees: AssigneeRef[] }>(
  card: T,
  userId: string
): T {
  if (!card.assignees.some((a) => a.user_id === userId)) {
    return card;
  }
  return {
    ...card,
    assignees: card.assignees.filter((a) => a.user_id !== userId),
  };
}

/**
 * Remove `userId` from every card in `columns` without mutating inputs.
 * Cards without `userId` keep their exact object reference.
 */
export function removeAssigneeFromCards(columns: Column[], userId: string): Column[] {
  return columns.map((col) => {
    let changed = false;
    const nextCards = col.cards.map((card) => {
      const updated = removeAssigneeFromCard(card, userId);
      if (updated !== card) {
        changed = true;
      }
      return updated;
    });
    return changed ? { ...col, cards: nextCards } : col;
  });
}
