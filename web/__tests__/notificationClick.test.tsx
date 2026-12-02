import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fc from "fast-check";
import { NotificationBell } from "@/components/NotificationBell";
import { NotificationList } from "@/components/notifications/NotificationList";
import { notificationTarget } from "@/lib/notificationTarget";
import type { AppNotification } from "@/lib/types";

const pushMock = vi.fn();
const handleErrorMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ status: "authenticated", logout: vi.fn() }),
}));

vi.mock("@/hooks/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError: handleErrorMock }),
}));

function makeNotification(id: string, isRead: boolean): AppNotification {
  return {
    notification_id: id,
    type: "assignment",
    message: `Assigned ${id}`,
    card_id: "c1",
    board_id: "b1",
    is_read: isRead,
    created_at: "2026-11-18T10:00:00Z",
  };
}

describe("Notification click navigation (Task 78.8, Property 94)", () => {
  const originalPublicUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://localhost:5000";
    pushMock.mockReset();
    handleErrorMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    process.env.NEXT_PUBLIC_API_BASE_URL = originalPublicUrl;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // Feature: kano, Property 94: Notification target and the deep-link opening rule
  it("Property 94: notificationTarget builds encoded board and card deep-link", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 36 }),
        fc.string({ minLength: 1, maxLength: 36 }),
        (boardId, cardId) => {
          expect(notificationTarget({ board_id: boardId, card_id: cardId })).toBe(
            `/boards/${encodeURIComponent(boardId)}?card=${encodeURIComponent(cardId)}`
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  it("read notification sends no PATCH, closes list, and calls router.push", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn();
    const onClose = vi.fn();

    render(
      <NotificationList
        items={[makeNotification("n-read", true)]}
        onMarkRead={onMarkRead}
        onClose={onClose}
      />
    );

    await user.click(screen.getByRole("link", { name: /Assigned n-read/i }));
    expect(onMarkRead).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith("/boards/b1?card=c1");
  });

  it("unread notification sends one PATCH, closes list, and pushes even when PATCH fails", async () => {
    const user = userEvent.setup();
    const unread = makeNotification("n-unread", false);
    const read = makeNotification("n-read", true);

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes("/api/notifications/overdue")) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { items: [], total: 0 } }), { status: 200 })
        );
      }
      if (url.includes("/api/notifications?") || url.endsWith("/api/notifications")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { items: [unread, read], page: 1, per_page: 20, total: 2, unread_count: 1 },
            }),
            { status: 200 }
          )
        );
      }
      if (url.endsWith("/api/notifications/n-unread/read") && init?.method === "PATCH") {
        return Promise.resolve(new Response(JSON.stringify({ error: "Fail" }), { status: 500 }));
      }
      return Promise.reject(new Error(`Unexpected ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<NotificationBell />);
    await user.click(screen.getByRole("button", { name: /Notifications/i }));

    const link = await screen.findByRole("link", { name: /Assigned n-unread/i });
    await user.click(link);

    await waitFor(() => {
      expect(handleErrorMock).toHaveBeenCalledTimes(1);
    });
    expect(pushMock).toHaveBeenCalledWith("/boards/b1?card=c1");
    expect(screen.queryByRole("region", { name: "Notifications" })).not.toBeInTheDocument();

    const patchCalls = fetchMock.mock.calls.filter(
      ([u, init]) => String(u).endsWith("/read") && init?.method === "PATCH"
    );
    expect(patchCalls).toHaveLength(1);
  });
});
