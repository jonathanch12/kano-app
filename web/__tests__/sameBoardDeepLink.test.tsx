import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fc from "fast-check";
import { BoardView } from "@/components/boards/BoardView";
import { useCardDeepLink } from "@/hooks/useCardDeepLink";
import type { BoardDetail } from "@/lib/types";

let mockSearchParams = new URLSearchParams();
const handleErrorMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => mockSearchParams,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { user_id: "u1", name: "User", email: "u@b.c", created_at: "" },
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

function makeBoard(title = "Card One"): BoardDetail {
  return {
    board_id: "b1",
    name: "Roadmap",
    my_role: "member",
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
            title,
            description: null,
            due_date: null,
            labels: [],
            assignees: [],
            status: "NOT_STARTED",
            completed_at: null,
            order: 1,
            checklist_done: 0,
            checklist_total: 0,
            link_count: 0,
            created_at: "2026-11-18T00:00:00Z",
            updated_at: "2026-11-18T00:00:00Z",
          },
          {
            card_id: "c2",
            board_id: "b1",
            column_id: "col-1",
            title: "Card Two",
            description: null,
            due_date: null,
            labels: [],
            assignees: [],
            status: "NOT_STARTED",
            completed_at: null,
            order: 2,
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

function stubCardFetch() {
  const fetchMock = vi.fn((url: string) => {
    const target = String(url);
    if (target.endsWith("/members")) {
      return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    }
    if (target.includes("/comments")) {
      return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    }
    if (target.endsWith("/api/cards/c1")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: { ...makeBoard().columns[0].cards[0], checklist: [], links: [] },
          }),
          { status: 200 }
        )
      );
    }
    if (target.endsWith("/api/cards/c2")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: { ...makeBoard().columns[0].cards[1], checklist: [], links: [] },
          }),
          { status: 200 }
        )
      );
    }
    return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Same-board deep link (Task 78.9, Properties 94 & 80)", () => {
  const originalPublicUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://localhost:5000";
    mockSearchParams = new URLSearchParams();
    handleErrorMock.mockReset();
    window.history.replaceState(null, "", "/boards/b1");
  });

  afterEach(() => {
    cleanup();
    process.env.NEXT_PUBLIC_API_BASE_URL = originalPublicUrl;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // Feature: kano, Property 94: Notification target and the deep-link opening rule
  // Feature: kano, Property 80: Deep-link resolution and the open-once rule
  it("opens when card param changes to known card, ignores unknown, closes & reopens on repeat", async () => {
    const user = userEvent.setup();
    const fetchMock = stubCardFetch();
    const replaceSpy = vi.spyOn(window.history, "replaceState");

    const { rerender } = render(<BoardView board={makeBoard()} initialCardId={null} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Unknown card opens nothing and shows no toast
    mockSearchParams = new URLSearchParams("card=missing");
    rerender(<BoardView board={makeBoard()} initialCardId={null} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(handleErrorMock).not.toHaveBeenCalled();

    // Repeated card param uses first value
    mockSearchParams = new URLSearchParams("card=c1&card=c2");
    rerender(<BoardView board={makeBoard()} initialCardId={null} />);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByDisplayValue("Card One")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/api/cards/c1"))
    ).toHaveLength(1);

    // Close strips param and does not reopen when columns/board rerender
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(replaceSpy).toHaveBeenCalledTimes(1);

    mockSearchParams = new URLSearchParams();
    rerender(<BoardView board={makeBoard("Renamed")} initialCardId={null} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Selecting same notification again opens modal again
    mockSearchParams = new URLSearchParams("card=c1");
    rerender(<BoardView board={makeBoard("Renamed")} initialCardId={null} />);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("Property 80 & 94: sequence of card params opens exactly once per change to a matching card", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(null, "", "c1", "c2", "missing"), {
          minLength: 1,
          maxLength: 8,
        }),
        (sequence) => {
          cleanup();
          const openSpy = vi.fn();
          const cols = makeBoard().columns;
          mockSearchParams = new URLSearchParams();
          const { rerender } = renderHook(() => useCardDeepLink(null, cols, openSpy));

          let prev: string | null = null;
          let expectedOpens = 0;

          for (const raw of sequence) {
            const normalized = raw && raw.length > 0 ? raw : null;
            mockSearchParams =
              raw === null ? new URLSearchParams() : new URLSearchParams(`card=${raw}`);
            rerender();

            if (normalized !== prev) {
              prev = normalized;
              if (normalized === "c1" || normalized === "c2") {
                expectedOpens += 1;
              }
            }
          }

          expect(openSpy).toHaveBeenCalledTimes(expectedOpens);
        }
      ),
      { numRuns: 50 }
    );
  });
});
