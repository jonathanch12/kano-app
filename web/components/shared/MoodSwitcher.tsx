"use client";

import { Moon, Sun, Trees } from "lucide-react";
import { BaseButton } from "@/components/shared/BaseButton";
import { useTheme } from "@/components/shared/ThemeProvider";
import { cn } from "@/lib/cn";
import { ENVIRONMENT_MOODS, MOOD_META, type EnvironmentMood } from "@/lib/theme";

function MoodIcon({ mood }: { mood: EnvironmentMood }) {
  if (mood === "pine") {
    return <Trees className="size-4 shrink-0" aria-hidden="true" />;
  }
  if (mood === "dusk") {
    return <Moon className="size-4 shrink-0" aria-hidden="true" />;
  }
  return <Sun className="size-4 shrink-0" aria-hidden="true" />;
}

/** Accessible Environment_Mood switcher pill control for Morning Mist, Riverbank Pine, and Dusk Paddle. */
export function MoodSwitcher() {
  const { mood, setMood } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Environment mood"
      className="inline-flex items-center gap-0.5 rounded-full p-0.5 bg-sunken border border-line"
    >
      {ENVIRONMENT_MOODS.map((option) => {
        const active = mood === option;
        const meta = MOOD_META[option];
        return (
          <BaseButton
            key={option}
            variant="ghost"
            role="radio"
            aria-checked={active}
            aria-label={meta.label}
            title={meta.label}
            onClick={() => setMood(option)}
            className={cn(
              "px-2.5 sm:px-3 py-1 text-xs rounded-full",
              active
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] hover:bg-[var(--pill-active-bg)] hover:text-[var(--pill-active-text)] shadow-rest"
                : "text-ink-muted hover:text-ink hover:bg-surface"
            )}
          >
            <MoodIcon mood={option} />
            <span className="hidden md:inline">{meta.shortLabel}</span>
          </BaseButton>
        );
      })}
    </div>
  );
}
