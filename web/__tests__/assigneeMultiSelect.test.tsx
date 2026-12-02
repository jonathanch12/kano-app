import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssigneeMultiSelect } from "@/components/cards/AssigneeMultiSelect";
import { assigneeOptions } from "@/lib/assignees";
import type { Member } from "@/lib/types";

function makeMembers(count: number): Member[] {
  return Array.from({ length: count }, (_, i) => ({
    user_id: `u-${i + 1}`,
    name: `User ${i + 1}`,
    email: `user${i + 1}@example.com`,
    role: "member" as const,
  }));
}

describe("AssigneeMultiSelect (Task 78.4)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders group 'Assignees', excludes guests via assigneeOptions, and disables fieldset when disabled", () => {
    const members: Member[] = [
      ...makeMembers(2),
      { user_id: "u-guest", name: "Guest Person", email: "g@e.com", role: "guest" },
    ];
    const options = assigneeOptions(members);

    render(
      <AssigneeMultiSelect
        options={options}
        selected={["u-1"]}
        onChange={vi.fn()}
        disabled={true}
        idPrefix="test"
      />
    );

    const group = screen.getByRole("group", { name: "Assignees" });
    expect(group).toBeDisabled();
    expect(within(group).queryByLabelText("Guest Person")).not.toBeInTheDocument();
    expect(within(group).getByLabelText("User 1")).toBeDisabled();
    expect(within(group).getByRole("button", { name: "Remove User 1" })).toBeDisabled();
  });

  it("disables unselected checkboxes and shows limit status at 10 selected, while selected stay enabled", async () => {
    const user = userEvent.setup();
    const options = makeMembers(11);
    const initial = options.slice(0, 10).map((m) => m.user_id);

    function Harness() {
      const [selected, setSelected] = useState(initial);
      return (
        <AssigneeMultiSelect
          options={options}
          selected={selected}
          onChange={setSelected}
          disabled={false}
          idPrefix="limit"
        />
      );
    }

    render(<Harness />);

    expect(screen.getByRole("status")).toHaveTextContent("Limit of 10 assignees reached");
    expect(screen.getByLabelText("User 11")).toBeDisabled();
    expect(screen.getByLabelText("User 1")).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Remove User 1" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByLabelText("User 11")).toBeEnabled();
  });

  it("supports Space key toggling and renders a chip for a selected id outside options", async () => {
    const user = userEvent.setup();
    const options = makeMembers(2);
    const onChange = vi.fn();

    render(
      <AssigneeMultiSelect
        options={options}
        selected={["u-former"]}
        onChange={onChange}
        disabled={false}
        idPrefix="kb"
        assignees={[{ user_id: "u-former", name: "Former Member" }]}
      />
    );

    expect(screen.getByText("Former Member")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Former Member" })).toBeInTheDocument();

    const checkbox = screen.getByLabelText("User 1");
    checkbox.focus();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith(["u-former", "u-1"]);
  });
});
