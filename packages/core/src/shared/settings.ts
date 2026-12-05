import { z } from 'zod';
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME } from './theme/presets.js';
import { themeSchema } from './theme/tokens.js';

/** App-wide settings: apply to every world. */

export const appearanceSchema = z.object({
  mode: z.enum(['light', 'dark', 'system']).default('system'),
  lightThemeId: z.string().default(DEFAULT_LIGHT_THEME),
  darkThemeId: z.string().default(DEFAULT_DARK_THEME),
  customThemes: z.array(themeSchema).default([]),
});

export const recentWorldSchema = z.object({
  name: z.string(),
  path: z.string(),
  genre: z.enum(['fantasy', 'scifi', 'modern', 'blank']).nullable(),
  lastOpened: z.string(),
});

export const appSettingsSchema = z.object({
  appearance: appearanceSchema.default(appearanceSchema.parse({})),
  recentWorlds: z.array(recentWorldSchema).default([]),
  lastWorldPath: z.string().nullable().default(null),
});

export type Appearance = z.infer<typeof appearanceSchema>;
export type AppSettings = z.infer<typeof appSettingsSchema>;

/**
 * What the UI may change through the settings API. Deliberately has no defaults: a missing
 * field means "leave it alone". (`appearanceSchema.partial()` would still fill in defaults and
 * silently reset fields the caller never sent.)
 */
export const updateAppearanceInput = z.object({
  mode: z.enum(['light', 'dark', 'system']).optional(),
  lightThemeId: z.string().optional(),
  darkThemeId: z.string().optional(),
  customThemes: z.array(themeSchema).optional(),
});
