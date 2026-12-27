import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Header } from "@/components/Header";
import { ThemeProvider } from "@/components/shared/ThemeProvider";
import { AuthContext } from "@/lib/authContext";
import {
  DEFAULT_MOOD,
  ENVIRONMENT_MOODS,
  parseMood,
  readStoredMood,
  THEME_STORAGE_KEY,
  writeStoredMood,
  type EnvironmentMood,
} from "@/lib/theme";
import type { AuthContextValue } from "@/lib/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/welcome",
}));

function makeAuthValue(): AuthContextValue {
  return {
    user: null,
    accessToken: null,
    refreshToken: null,
    status: "anonymous",
    login: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    setAccessToken: vi.fn(),
  };
}

describe("Environment mood helpers and ThemeProvider (Task 92.1)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset.theme = DEFAULT_MOOD;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // Feature: kano, Property 95: Environment mood parsing and persistence
  it("Property 95: parseMood normalizes arbitrary inputs and storage round-trips safely", () => {
    fc.assert(
      fc.property(fc.anything(), (value) => {
        const result = parseMood(value);
        if (
          typeof value === "string" &&
          (ENVIRONMENT_MOODS as readonly string[]).includes(value)
        ) {
          expect(result).toBe(value);
        } else {
          expect(result).toBe(DEFAULT_MOOD);
        }
      }),
      { numRuns: 100 }
    );

    fc.assert(
      fc.property(fc.constantFrom<EnvironmentMood>("morning", "pine", "dusk"), (mood) => {
        writeStoredMood(mood);
        expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(mood);
        expect(readStoredMood()).toBe(mood);
      }),
      { numRuns: 100 }
    );
  });

  it("falls back to morning without throwing when localStorage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Quota exceeded");
    });

    expect(readStoredMood()).toBe("morning");
    expect(() => writeStoredMood("dusk")).not.toThrow();
  });

  it("MoodSwitcher inside Header updates data-theme and localStorage with zero fetch or cookie writes", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const cookieSetter = vi.spyOn(document, "cookie", "set");

    render(
      <ThemeProvider>
        <AuthContext.Provider value={makeAuthValue()}>
          <Header />
        </AuthContext.Provider>
      </ThemeProvider>
    );

    const group = screen.getByRole("radiogroup", { name: "Environment mood" });
    const morningBtn = within(group).getByRole("radio", { name: "Morning Mist" });
    const pineBtn = within(group).getByRole("radio", { name: "Riverbank Pine" });
    const duskBtn = within(group).getByRole("radio", { name: "Dusk Paddle" });

    expect(morningBtn).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.theme).toBe("morning");

    await user.click(pineBtn);
    expect(pineBtn).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.theme).toBe("pine");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("pine");

    await user.click(duskBtn);
    expect(duskBtn).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.theme).toBe("dusk");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dusk");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(cookieSetter).not.toHaveBeenCalled();
  });
});
