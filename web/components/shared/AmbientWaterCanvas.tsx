"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "@/components/shared/ThemeProvider";
import type { EnvironmentMood } from "@/lib/theme";

interface WaterPalette {
  bgTop: string;
  bgBottom: string;
  lineColor: string;
  causticColor: string;
  ripplePrefix: string;
  rippleAlpha: number;
  speed: number;
  waveAmp: number;
}

const WATER_PALETTES: Record<EnvironmentMood, WaterPalette> = {
  morning: {
    bgTop: "#F4F6F4",
    bgBottom: "#E7EEEC",
    lineColor: "rgba(31, 58, 61, 0.055)",
    causticColor: "rgba(255, 252, 245, 0.42)",
    ripplePrefix: "rgba(31, 58, 61, ",
    rippleAlpha: 0.18,
    speed: 0.35,
    waveAmp: 14,
  },
  pine: {
    bgTop: "#E9EFEA",
    bgBottom: "#D6E2D9",
    lineColor: "rgba(30, 56, 45, 0.08)",
    causticColor: "rgba(235, 248, 232, 0.36)",
    ripplePrefix: "rgba(59, 99, 78, ",
    rippleAlpha: 0.2,
    speed: 0.5,
    waveAmp: 18,
  },
  dusk: {
    bgTop: "#0E1B24",
    bgBottom: "#081118",
    lineColor: "rgba(180, 212, 235, 0.065)",
    causticColor: "rgba(240, 180, 90, 0.08)",
    ripplePrefix: "rgba(240, 180, 90, ",
    rippleAlpha: 0.26,
    speed: 0.28,
    waveAmp: 12,
  },
};

interface Caustic {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  lineWidth: number;
}

/** Full-viewport ambient water canvas with sine-wave currents, caustics, and click ripples. */
export function AmbientWaterCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { mood } = useTheme();
  const paletteRef = useRef<WaterPalette>(WATER_PALETTES[mood]);

  useEffect(() => {
    paletteRef.current = WATER_PALETTES[mood];
  }, [mood]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth || 1280;
    let height = window.innerHeight || 720;
    let frameId: number | null = null;
    const rippleTimers: number[] = [];
    const ripples: Ripple[] = [];
    const caustics: Caustic[] = [];
    let time = 0;

    const resize = () => {
      width = window.innerWidth || 1280;
      height = window.innerHeight || 720;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const initCaustics = () => {
      caustics.length = 0;
      for (let i = 0; i < 5; i += 1) {
        caustics.push({
          x: ((i + 0.5) / 5) * width,
          y: ((i * 37) % 100) * 0.01 * height,
          r: 170 + (i % 3) * 60,
          vx: (i % 2 === 0 ? 1 : -1) * (0.14 + i * 0.03),
          vy: i % 2 === 0 ? 0.04 : -0.04,
          phase: i * 1.3,
        });
      }
    };

    const drawFrame = () => {
      const p = paletteRef.current;
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, p.bgTop);
      grad.addColorStop(1, p.bgBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (const c of caustics) {
        if (!reducedMotion) {
          c.x += c.vx * p.speed;
          c.y += c.vy + Math.sin(time + c.phase) * 0.1;
          if (c.x < -c.r) c.x = width + c.r;
          if (c.x > width + c.r) c.x = -c.r;
          if (c.y < -c.r) c.y = height + c.r;
          if (c.y > height + c.r) c.y = -c.r;
        }
        const cg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
        cg.addColorStop(0, p.causticColor);
        cg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = p.lineColor;
      ctx.lineWidth = 1.2;
      const lineCount = 9;
      const spacing = height / (lineCount - 1);
      for (let i = 0; i < lineCount; i += 1) {
        const baseY = i * spacing;
        ctx.beginPath();
        for (let x = -20; x <= width + 20; x += 32) {
          const wave1 = Math.sin(x * 0.004 + time + i * 0.7) * p.waveAmp;
          const wave2 = Math.cos(x * 0.002 - time * 0.6 + i) * (p.waveAmp * 0.45);
          if (x === -20) {
            ctx.moveTo(x, baseY + wave1 + wave2);
          } else {
            ctx.lineTo(x, baseY + wave1 + wave2);
          }
        }
        ctx.stroke();
      }

      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i];
        rp.r += 1.55;
        const progress = rp.r / rp.maxR;
        const alpha = rp.alpha * (1 - progress);
        if (progress >= 1 || alpha <= 0.005) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `${p.ripplePrefix}${alpha.toFixed(3)})`;
        ctx.lineWidth = rp.lineWidth * (1 - progress * 0.5);
        ctx.stroke();
      }
    };

    const tick = () => {
      time += 0.012 * (paletteRef.current.speed / 0.35);
      drawFrame();
      frameId = window.requestAnimationFrame(tick);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (reducedMotion) {
        return;
      }
      const p = paletteRef.current;
      ripples.push({
        x: event.clientX,
        y: event.clientY,
        r: 6,
        maxR: 155,
        alpha: p.rippleAlpha,
        lineWidth: 1.5,
      });
      const timer = window.setTimeout(() => {
        ripples.push({
          x: event.clientX,
          y: event.clientY,
          r: 4,
          maxR: 112,
          alpha: p.rippleAlpha * 0.72,
          lineWidth: 1.1,
        });
      }, 140);
      rippleTimers.push(timer);
    };

    resize();
    initCaustics();
    drawFrame();

    window.addEventListener("resize", resize);
    if (!reducedMotion) {
      window.addEventListener("pointerdown", handlePointerDown, { passive: true });
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
      for (const timer of rippleTimers) {
        window.clearTimeout(timer);
      }
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 h-full w-full pointer-events-none"
    />
  );
}
