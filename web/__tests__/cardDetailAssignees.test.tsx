import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardRoleProvider } from "@/components/boards/BoardRoleContext";
import { CardDetailModal } from "@/components/cards/CardDetailModal";
import { AddCardForm } from "@/components/cards/AddCardForm";
import type { BoardCard, Member } from "@/lib/types";

const handleErrorMock = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      user_id: "u1",
      name: "Alice",
      email: "alice@example.com",
      created_at: "2026-11-18T00:00:00Z",
    },
    status: "authenticated",
    logout: vi.fn(),
  }),
}));

vi.mock("@/hooks/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError: handleErrorMock }),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn(), loading: vi.fn() },
}));

const MEMBERS: Member[] = [
  { user_id: "u1", name: "Alice", email: "a@e.com", role: "admin" },
  { user_id: "u2", name: "Bob", email: "b@e.com", role: "member" },
  { user_id: "u3", name: "Guest", email: "g@e.com", role: "guest" },
];

function makeCard(assignees = [{ user_id: "u1", name: "Alice" }]): BoardCard {
  return {
    card_id: "c1",
    board_id: "b1",
    column_id: "col-1",
    title: "Task",
    description: "Desc",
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

describe("CardDetailModal assignees (Task 78.6)", () => {
  const originalPublicUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://localhost:5000";
    handleErrorMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    process.env.NEXT_PUBLIC_API_BASE_URL = originalPublicUrl;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sends assignee_ids only when set changes, skips request for reordered same set, and omits assignee_ids on title-only change", async () => {
    const user = userEvent.setup();
    const card = makeCard([
      { user_id: "u1", name: "Alice" },
      { user_id: "u2", name: "Bob" },
    ]);
    const onUpdated = vi.fn();
    const onClose = vi.fn();

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/comments")) {
        return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
      }
      if (url.endsWith("/cards/c1") && (!init?.method || init.method === "GET")) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { ...card, checklist: [], links: [] } }), {
            status: 200,
          })
        );
      }
      if (url.endsWith("/cards/c1") && init?.method === "PATCH") {
        const body = JSON.parse(init.body as string);
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                ...card,
                ...body,
                assignees: [{ user_id: "u2", name: "Bob" }],
              },
            }),
            { status: 200 }
          )
        );
      }
      return Promise.reject(new Error("Unexpected"));
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1. Uncheck u1 and re-check u1 -> same set in different order -> no PATCH
    const { rerender } = render(
      <BoardRoleProvider role="admin">
        <CardDetailModal
          card={card}
          members={MEMBERS}
          onClose={onClose}
          onUpdated={onUpdated}
          onDeleted={vi.fn()}
        />
      </BoardRoleProvider>
    );

    await user.click(screen.getByLabelText("Alice"));
    await user.click(screen.getByLabelText("Alice"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")
    ).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);

    // 2. Title-only change omits assignee_ids
    rerender(
      <BoardRoleProvider role="admin">
        <CardDetailModal
          key="c1-title"
          card={card}
          members={MEMBERS}
          onClose={vi.fn()}
          onUpdated={onUpdated}
          onDeleted={vi.fn()}
        />
      </BoardRoleProvider>
    );
    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "Updated Title");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalled();
    });
    const patchCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH");
    expect(JSON.parse(patchCalls[0][1]!.body as string)).toEqual({ title: "Updated Title" });

    // 3. Changing set sends full assignee_ids list and passes returned card to onUpdated
    onUpdated.mockReset();
    rerender(
      <BoardRoleProvider role="admin">
        <CardDetailModal
          key="c1-set"
          card={card}
          members={MEMBERS}
          onClose={vi.fn()}
          onUpdated={onUpdated}
          onDeleted={vi.fn()}
        />
      </BoardRoleProvider>
    );
    await user.click(screen.getByLabelText("Alice"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalledWith(
        expect.objectContaining({ assignees: [{ user_id: "u2", name: "Bob" }] })
      );
    });
    const lastPatch = fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH").pop();
    expect(JSON.parse(lastPatch![1]!.body as string)).toEqual({ assignee_ids: ["u2"] });
  });

  it("keeps selection and calls handleError on PATCH failure; disables control for guest; create sends title only", async () => {
    const user = userEvent.setup();
    const card = makeCard([{ user_id: "u1", name: "Alice" }]);

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/comments")) {
        return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
      }
      if (url.endsWith("/cards/c1") && (!init?.method || init.method === "GET")) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { ...card, checklist: [], links: [] } }), {
            status: 200,
          })
        );
      }
      if (url.endsWith("/cards/c1") && init?.method === "PATCH") {
        return Promise.resolve(new Response(JSON.stringify({ error: "Bad" }), { status: 400 }));
      }
      if (url.endsWith("/columns/col-1/cards") && init?.method === "POST") {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { ...card, title: "Brand New", assignees: [] } }), {
            status: 201,
          })
        );
      }
      return Promise.reject(new Error("Unexpected"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <BoardRoleProvider role="member">
        <CardDetailModal
          card={card}
          members={MEMBERS}
          onClose={vi.fn()}
          onUpdated={vi.fn()}
          onDeleted={vi.fn()}
        />
      </BoardRoleProvider>
    );

    await user.click(screen.getByLabelText("Bob"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(handleErrorMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByLabelText("Bob")).toBeChecked();

    rerender(
      <BoardRoleProvider role="guest">
        <CardDetailModal
          key="c1-guest"
          card={card}
          members={MEMBERS}
          onClose={vi.fn()}
          onUpdated={vi.fn()}
          onDeleted={vi.fn()}
        />
      </BoardRoleProvider>
    );
    expect(screen.getByRole("group", { name: "Assignees" })).toBeDisabled();

    render(
      <BoardRoleProvider role="member">
        <AddCardForm columnId="col-1" onAdded={vi.fn()} />
      </BoardRoleProvider>
    );
    await user.click(screen.getByRole("button", { name: /Add a card/i }));
    await user.type(screen.getByLabelText("Card title"), "Brand New");
    await user.click(screen.getByRole("button", { name: "Add card" }));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
      expect(postCall).toBeDefined();
      expect(JSON.parse(postCall![1]!.body as string)).toEqual({ title: "Brand New" });
    });
  });
});
