import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { AmbientWaterCanvas } from "@/components/shared/AmbientWaterCanvas";
import { ThemeProvider } from "@/components/shared/ThemeProvider";

function mockCanvasContext() {
  const grad = { addColorStop: vi.fn() };
  const ctx = {
    setTransform: vi.fn(),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
  };
  return vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
}

function mockMatchMedia(reducedMotion: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion") ? reducedMotion : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  );
}

describe("AmbientWaterCanvas (Task 92.2)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // Feature: kano, Property 97: Reduced-motion and non-interactive ambient canvas
  it("Property 97: renders aria-hidden pointer-events-none canvas and skips rAF when reduced motion is enabled", () => {
    mockCanvasContext();
    mockMatchMedia(true);
    const rafSpy = vi.spyOn(window, "requestAnimationFrame");

    const { container } = render(
      <ThemeProvider>
        <AmbientWaterCanvas />
      </ThemeProvider>
    );

    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas?.className).toContain("pointer-events-none");
    expect(rafSpy).not.toHaveBeenCalled();
  });

  it("starts animation when motion is allowed and cancels frame and listeners on unmount", () => {
    mockCanvasContext();
    mockMatchMedia(false);
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(42);
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame");
    const removeListenerSpy = vi.spyOn(window, "removeEventListener");

    const { unmount } = render(
      <ThemeProvider>
        <AmbientWaterCanvas />
      </ThemeProvider>
    );

    expect(rafSpy).toHaveBeenCalled();
    unmount();

    expect(cancelSpy).toHaveBeenCalledWith(42);
    const removedEvents = removeListenerSpy.mock.calls.map((c) => c[0]);
    expect(removedEvents).toContain("resize");
    expect(removedEvents).toContain("pointerdown");
  });
});
