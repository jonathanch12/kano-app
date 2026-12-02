import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  assigneeOptions,
  MAX_ASSIGNEES,
  sameIdSet,
  toggleAssignee,
} from "@/lib/assignees";
import { diffCardFields, type CardEditableFields } from "@/lib/format";
import { CARD_STATUSES } from "@/lib/status";
import type { Member, Role } from "@/lib/types";

const roleArb: fc.Arbitrary<Role> = fc.constantFrom(
  "admin",
  "manager",
  "member",
  "guest"
);

const editableCardArb: fc.Arbitrary<CardEditableFields> = fc.record({
  title: fc.string({ minLength: 1, maxLength: 30 }),
  description: fc.option(fc.string({ maxLength: 40 }), { nil: null }),
  due_date: fc.option(fc.constant("2026-12-01"), { nil: null }),
  labels: fc.array(fc.string({ minLength: 1, maxLength: 8 }), { maxLength: 3 }),
  assignee_ids: fc.array(fc.uuid(), { maxLength: 5 }),
  status: fc.constantFrom(...CARD_STATUSES),
});

describe("V16 assignee selection and form diff (Property 92)", () => {
  // Feature: kano, Property 92: Client assignee selection and form diff
  it("Property 92: sameIdSet is reflexive, symmetric, and ignores order and repeats", () => {
    fc.assert(
      fc.property(
        fc.array(fc.uuid(), { maxLength: 10 }),
        fc.array(fc.uuid(), { maxLength: 10 }),
        (a, b) => {
          expect(sameIdSet(a, a)).toBe(true);
          expect(sameIdSet(a, [...a].reverse())).toBe(true);
          expect(sameIdSet(a, [...a, ...a])).toBe(true);
          expect(sameIdSet(a, b)).toBe(sameIdSet(b, a));
        }
      ),
      { numRuns: 100 }
    );
  });

  it("Property 92: diffCardFields sends assignee_ids iff sets differ, and reordered same set produces empty diff", () => {
    fc.assert(
      fc.property(editableCardArb, editableCardArb, (orig, edited) => {
        const diff = diffCardFields(orig, edited);
        if (sameIdSet(orig.assignee_ids, edited.assignee_ids)) {
          expect("assignee_ids" in diff).toBe(false);
        } else {
          expect(diff.assignee_ids).toEqual(edited.assignee_ids);
        }

        const reordered: CardEditableFields = {
          ...orig,
          assignee_ids: [...orig.assignee_ids].reverse(),
        };
        expect(diffCardFields(orig, reordered)).toEqual({});
      }),
      { numRuns: 100 }
    );
  });

  it("Property 92: toggleAssignee enforces limit 10, no duplicates, remove/add semantics", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.uuid(), { maxLength: MAX_ASSIGNEES }),
        fc.uuid(),
        (selected, id) => {
          const next = toggleAssignee(selected, id);
          expect(next.length).toBeLessThanOrEqual(MAX_ASSIGNEES);
          expect(new Set(next).size).toBe(next.length);

          if (selected.includes(id)) {
            expect(next).not.toContain(id);
            expect(next.length).toBe(selected.length - 1);
          } else if (selected.length < MAX_ASSIGNEES) {
            expect(next).toContain(id);
            expect(next.length).toBe(selected.length + 1);
          } else {
            expect(next).toEqual(selected);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("Property 92: assigneeOptions excludes guests and keeps every other member once", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(
          fc.record({
            user_id: fc.uuid(),
            name: fc.string({ minLength: 1, maxLength: 20 }),
            email: fc.emailAddress(),
            role: roleArb,
          }),
          { selector: (m: Member) => m.user_id, maxLength: 15 }
        ),
        (members) => {
          const opts = assigneeOptions(members);
          expect(opts.every((m) => m.role !== "guest")).toBe(true);
          const expectedIds = members
            .filter((m) => m.role !== "guest")
            .map((m) => m.user_id);
          expect(opts.map((m) => m.user_id)).toEqual(expectedIds);
        }
      ),
      { numRuns: 100 }
    );
  });
});
