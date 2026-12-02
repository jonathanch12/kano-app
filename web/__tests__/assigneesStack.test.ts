import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  initials,
  MAX_AVATARS,
  removeAssigneeFromCards,
  visibleAssignees,
} from "@/lib/assignees";
import type { AssigneeRef, Column } from "@/lib/types";

const assigneeArb: fc.Arbitrary<AssigneeRef> = fc.record({
  user_id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 24 }),
});

function makeColumn(cards: { card_id: string; assignees: AssigneeRef[] }[]): Column {
  return {
    column_id: "col-1",
    board_id: "b1",
    name: "To Do",
    order: 1,
    cards: cards.map((c, idx) => ({
      card_id: c.card_id,
      board_id: "b1",
      column_id: "col-1",
      title: `Card ${idx}`,
      description: null,
      due_date: null,
      labels: [],
      assignees: c.assignees,
      status: "NOT_STARTED",
      completed_at: null,
      order: idx + 1,
      checklist_done: 0,
      checklist_total: 0,
      link_count: 0,
      created_at: "2026-11-18T00:00:00Z",
      updated_at: "2026-11-18T00:00:00Z",
    })),
  };
}

describe("V16 avatar stack and board-state removal pure helpers (Property 93)", () => {
  // Feature: kano, Property 93: Avatar stack and removal from the board state
  it("Property 93: visibleAssignees returns first min(3, n) in order and overflow = max(0, n - 3)", () => {
    fc.assert(
      fc.property(fc.array(assigneeArb, { maxLength: 15 }), (list) => {
        const { shown, overflow } = visibleAssignees(list);
        expect(shown).toEqual(list.slice(0, MAX_AVATARS));
        expect(overflow).toBe(Math.max(0, list.length - MAX_AVATARS));
        expect(shown.length + overflow).toBe(list.length);
      }),
      { numRuns: 100 }
    );
  });

  it("initials handles one word, several words, extra spaces, and blank names", () => {
    expect(initials("Alice")).toBe("A");
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("  Grace   Brewster   Hopper ")).toBe("GB");
    expect(initials("")).toBe("?");
    expect(initials("   ")).toBe("?");
  });

  it("Property 93: removeAssigneeFromCards removes user, preserves order & untouched references, is immutable and idempotent", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            card_id: fc.uuid(),
            assignees: fc.uniqueArray(assigneeArb, {
              selector: (a) => a.user_id,
              maxLength: 5,
            }),
          }),
          { maxLength: 6 }
        ),
        fc.uuid(),
        (cardSpecs, targetId) => {
          const cols = [makeColumn(cardSpecs)];
          const snapshot = JSON.stringify(cols);

          const next = removeAssigneeFromCards(cols, targetId);
          expect(JSON.stringify(cols)).toBe(snapshot);

          next[0].cards.forEach((card, i) => {
            const orig = cols[0].cards[i];
            const hadTarget = orig.assignees.some((a) => a.user_id === targetId);
            if (!hadTarget) {
              expect(card).toBe(orig);
            } else {
              expect(card.assignees.some((a) => a.user_id === targetId)).toBe(false);
              expect(card.assignees).toEqual(
                orig.assignees.filter((a) => a.user_id !== targetId)
              );
            }
          });

          const twice = removeAssigneeFromCards(next, targetId);
          expect(twice).toEqual(next);
        }
      ),
      { numRuns: 100 }
    );
  });
});
