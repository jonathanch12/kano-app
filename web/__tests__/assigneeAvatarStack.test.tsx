import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { BoardRoleProvider } from "@/components/boards/BoardRoleContext";
import { AssigneeAvatarStack } from "@/components/cards/AssigneeAvatarStack";
import { CardItem } from "@/components/cards/CardItem";
import type { AssigneeRef, BoardCard } from "@/lib/types";

function makeAssignees(count: number): AssigneeRef[] {
  return Array.from({ length: count }, (_, i) => ({
    user_id: `u-${i + 1}`,
    name: `Person ${i + 1}`,
  }));
}

function makeCard(assignees: AssigneeRef[]): BoardCard {
  return {
    card_id: "c1",
    board_id: "b1",
    column_id: "col-1",
    title: "Card with assignees",
    description: null,
    due_date: null,
    labels: [],
    assignees,
    status: "NOT_STARTED",
    completed_at: null,
    order: 1,
    checklist_done: 0,
    checklist_total: 0,
    link_count: 0,
    created_at: "2026-11-18T00:00:00Z",
    updated_at: "2026-11-18T00:00:00Z",
  };
}

describe("AssigneeAvatarStack and CardItem (Task 78.5, Property 93)", () => {
  afterEach(() => {
    cleanup();
  });

  // Feature: kano, Property 93: Avatar stack and removal from the board state
  it("Property 93 (rendered): renders nothing for 0, up to 3 avatars, and +N chip for >3", () => {
    const { container, rerender } = render(<AssigneeAvatarStack assignees={[]} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    rerender(<AssigneeAvatarStack assignees={makeAssignees(3)} />);
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByRole("img", { name: "Person 1" })).toBeInTheDocument();
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();

    rerender(<AssigneeAvatarStack assignees={makeAssignees(4)} />);
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByLabelText("1 more assignees")).toHaveTextContent("+1");

    rerender(<AssigneeAvatarStack assignees={makeAssignees(10)} />);
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByLabelText("7 more assignees")).toHaveTextContent("+7");
  });

  it("CardItem renders AssigneeAvatarStack and no single-assignee text", () => {
    render(
      <BoardRoleProvider role="member">
        <CardItem card={makeCard([{ user_id: "u1", name: "Ada Lovelace" }])} />
      </BoardRoleProvider>
    );

    expect(screen.getByRole("img", { name: "Ada Lovelace" })).toHaveTextContent("AL");
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
  });
});
