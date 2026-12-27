"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_MOOD,
  readStoredMood,
  writeStoredMood,
  type EnvironmentMood,
} from "@/lib/theme";

export interface ThemeContextValue {
  mood: EnvironmentMood;
  setMood: (next: EnvironmentMood) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mood: DEFAULT_MOOD,
  setMood: () => {},
});

/** Provides Environment_Mood state, syncing document data-theme and localStorage. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mood, setMoodState] = useState<EnvironmentMood>(DEFAULT_MOOD);

  useEffect(() => {
    const stored = readStoredMood();
    setMoodState(stored);
    document.documentElement.dataset.theme = stored;
  }, []);

  const setMood = useCallback((next: EnvironmentMood) => {
    setMoodState(next);
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = next;
    }
    writeStoredMood(next);
  }, []);

  const value = useMemo(() => ({ mood, setMood }), [mood, setMood]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
