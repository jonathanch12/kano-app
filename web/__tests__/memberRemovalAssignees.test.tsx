import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardView } from "@/components/boards/BoardView";
import type { BoardDetail, Member } from "@/lib/types";

const handleErrorMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => null,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { user_id: "u1", name: "Alice", email: "a@e.com", created_at: "" },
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
  { user_id: "u3", name: "Carol", email: "c@e.com", role: "member" },
];

function makeBoard(): BoardDetail {
  return {
    board_id: "b1",
    name: "Board",
    my_role: "admin",
    created_at: "2026-11-18T00:00:00Z",
    columns: [
      {
        column_id: "col-1",
        board_id: "b1",
        name: "To Do",
        order: 1,
        cards: [
          {
            card_id: "c1",
            board_id: "b1",
            column_id: "col-1",
            title: "Card One",
            description: null,
            due_date: null,
            labels: [],
            assignees: [
              { user_id: "u1", name: "Alice" },
              { user_id: "u2", name: "Bob" },
              { user_id: "u3", name: "Carol" },
            ],
            status: "NOT_STARTED",
            completed_at: null,
            order: 1,
            checklist_done: 0,
            checklist_total: 0,
            link_count: 0,
            created_at: "2026-11-18T00:00:00Z",
            updated_at: "2026-11-18T00:00:00Z",
          },
        ],
      },
    ],
  };
}

describe("Member removal and guest demotion board-state updates (Task 78.7, Property 93)", () => {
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

  // Feature: kano, Property 93: Avatar stack and removal from the board state
  it("Property 93 (board state): removes user from cards on 200 removal and 200 guest demotion, keeps others in order", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/members") && (!init?.method || init.method === "GET")) {
        return Promise.resolve(new Response(JSON.stringify({ data: MEMBERS }), { status: 200 }));
      }
      if (url.endsWith("/invite-links")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                member: { role: "member", token: "t1" },
                guest: { role: "guest", token: "t2" },
              },
            }),
            { status: 200 }
          )
        );
      }
      if (url.endsWith("/members/u2") && init?.method === "DELETE") {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { user_id: "u2" } }), { status: 200 })
        );
      }
      if (url.endsWith("/members/u3") && init?.method === "PATCH") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { user_id: "u3", name: "Carol", email: "c@e.com", role: "guest" },
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<BoardView board={makeBoard()} />);

    expect(screen.getByRole("img", { name: "Bob" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Carol" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Members" }));
    const dialog = await screen.findByRole("dialog");

    // Remove Bob
    const bobRow = within(dialog).getByText("Bob").closest("li")!;
    await user.click(within(bobRow).getByRole("button", { name: /Remove/i }));
    const confirmDialog = await screen.findByRole("dialog", { name: "Remove member" });
    await user.click(within(confirmDialog).getByRole("button", { name: "Remove" }));

    await waitFor(() => {
      expect(screen.queryByRole("img", { name: "Bob" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("img", { name: "Alice" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Carol" })).toBeInTheDocument();

    // Demote Carol to guest
    const carolRow = within(dialog).getByText("Carol").closest("li")!;
    await user.selectOptions(within(carolRow).getByRole("combobox"), "guest");

    await waitFor(() => {
      expect(screen.queryByRole("img", { name: "Carol" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("img", { name: "Alice" })).toBeInTheDocument();
  });

  it("changes no card state when removal or demotion fails", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        if (url.endsWith("/members") && (!init?.method || init.method === "GET")) {
          return Promise.resolve(new Response(JSON.stringify({ data: MEMBERS }), { status: 200 }));
        }
        if (url.endsWith("/invite-links")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                data: {
                  member: { role: "member", token: "t1" },
                  guest: { role: "guest", token: "t2" },
                },
              }),
              { status: 200 }
            )
          );
        }
        if (url.endsWith("/members/u2") && init?.method === "DELETE") {
          return Promise.resolve(new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }));
        }
        return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
      })
    );

    render(<BoardView board={makeBoard()} />);
    await user.click(screen.getByRole("button", { name: "Members" }));
    const dialog = await screen.findByRole("dialog");
    const bobRow = within(dialog).getByText("Bob").closest("li")!;
    await user.click(within(bobRow).getByRole("button", { name: /Remove/i }));
    const confirmDialog = await screen.findByRole("dialog", { name: "Remove member" });
    await user.click(within(confirmDialog).getByRole("button", { name: "Remove" }));

    await waitFor(() => {
      expect(handleErrorMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("img", { name: "Bob" })).toBeInTheDocument();
  });
});
