import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import {
  DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME,
  PRESET_THEMES,
  resolveTheme,
  type ModePreference,
  type Theme,
  type ThemeMode,
} from '@wb/core/shared';
import { useSettings, useUpdateAppearance } from '@/lib/queries';

const CACHE_KEY = 'wb.theme.cache';

/** Write a theme's tokens onto the document as CSS variables. */
export function applyTokens(mode: ThemeMode, tokens: Record<string, string>) {
  const root = document.documentElement;
  root.dataset.theme = mode;
  for (const [key, value] of Object.entries(tokens)) root.style.setProperty(`--wb-${key}`, value);
}

/** Paint the last-used theme before React starts, so there is no flash of the default. */
export function initThemeFromCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as {
      mode: ThemeMode;
      tokens: Record<string, string>;
    } | null;
    if (cached) return applyTokens(cached.mode, cached.tokens);
  } catch {
    // ignore a bad cache
  }
  document.documentElement.dataset.theme = systemMode();
}

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');
const systemMode = (): ThemeMode => (darkQuery().matches ? 'dark' : 'light');

function useSystemMode(): ThemeMode {
  return useSyncExternalStore((cb) => {
    const q = darkQuery();
    q.addEventListener('change', cb);
    return () => q.removeEventListener('change', cb);
  }, systemMode);
}

/** The theme editor's unsaved draft: shown live across the app until saved or cancelled. */
interface PreviewState {
  draft: Theme | null;
  setDraft: (t: Theme | null) => void;
}
export const usePreviewTheme = create<PreviewState>((set) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
}));

export function allThemes(custom: Theme[]): Theme[] {
  return [...PRESET_THEMES, ...custom];
}

/** Current appearance: which themes are chosen, which one is showing, and setters. */
export function useAppearance() {
  const { data } = useSettings();
  const update = useUpdateAppearance();
  const system = useSystemMode();
  const appearance = data?.settings.appearance;
  const preference: ModePreference = appearance?.mode ?? 'system';
  const resolvedMode: ThemeMode = preference === 'system' ? system : preference;
  const themes = useMemo(
    () => allThemes(appearance?.customThemes ?? []),
    [appearance?.customThemes],
  );

  const find = (id: string | undefined, mode: ThemeMode) =>
    themes.find((t) => t.id === id && t.mode === mode) ??
    themes.find((t) => t.id === (mode === 'dark' ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME))!;

  const lightTheme = find(appearance?.lightThemeId, 'light');
  const darkTheme = find(appearance?.darkThemeId, 'dark');
  const activeTheme = resolvedMode === 'dark' ? darkTheme : lightTheme;

  return {
    loaded: !!appearance,
    preference,
    resolvedMode,
    themes,
    customThemes: appearance?.customThemes ?? [],
    lightTheme,
    darkTheme,
    activeTheme,
    setPreference: (mode: ModePreference) => update.mutate({ mode }),
    update: update.mutate,
    updateAsync: update.mutateAsync,
  };
}

/** Keeps the document's CSS variables in sync with settings and any live preview. */
export function ThemeRuntime() {
  const { loaded, activeTheme } = useAppearance();
  const draft = usePreviewTheme((s) => s.draft);
  const shown = draft ?? activeTheme;

  useEffect(() => {
    if (!loaded) return;
    const tokens = resolveTheme(shown);
    applyTokens(shown.mode, tokens);
    if (!draft) localStorage.setItem(CACHE_KEY, JSON.stringify({ mode: shown.mode, tokens }));
  }, [loaded, shown, draft]);

  return null;
}
