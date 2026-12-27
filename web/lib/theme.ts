export type EnvironmentMood = "morning" | "pine" | "dusk";

export const ENVIRONMENT_MOODS: readonly EnvironmentMood[] = [
  "morning",
  "pine",
  "dusk",
] as const;

export const DEFAULT_MOOD: EnvironmentMood = "morning";

export const THEME_STORAGE_KEY = "kano_theme_mood";

export interface MoodMeta {
  label: string;
  shortLabel: string;
}

export const MOOD_META: Record<EnvironmentMood, MoodMeta> = {
  morning: { label: "Morning Mist", shortLabel: "Morning" },
  pine: { label: "Riverbank Pine", shortLabel: "Pine" },
  dusk: { label: "Dusk Paddle", shortLabel: "Dusk" },
};

/** Normalize any unknown value to a valid EnvironmentMood, defaulting to morning. */
export function parseMood(value: unknown): EnvironmentMood {
  if (
    typeof value === "string" &&
    (ENVIRONMENT_MOODS as readonly string[]).includes(value)
  ) {
    return value as EnvironmentMood;
  }
  return DEFAULT_MOOD;
}

/** Read the persisted mood from localStorage with a safe fallback to morning. */
export function readStoredMood(): EnvironmentMood {
  if (typeof window === "undefined") {
    return DEFAULT_MOOD;
  }
  try {
    return parseMood(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_MOOD;
  }
}

/** Persist the selected mood to localStorage, ignoring storage access failures. */
export function writeStoredMood(mood: EnvironmentMood): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mood);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}
