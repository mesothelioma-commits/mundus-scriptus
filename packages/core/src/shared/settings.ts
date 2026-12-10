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

/**
 * Who may reach the app from other devices. `offline`: only this computer (the app's own
 * window). `lan`: browsers on the home network (private addresses only). `internet`: any
 * address, over HTTPS (or plain HTTP from a reverse proxy on this computer).
 */
export const NETWORK_MODES = ['offline', 'lan', 'internet'] as const;
export type NetworkMode = (typeof NETWORK_MODES)[number];

export const DEFAULT_HOST_PORT = 47_822;

export const hostSessionSchema = z.object({
  /** SHA-256 of the session cookie; the cookie itself is never stored. */
  id: z.string(),
  label: z.string(),
  created: z.string(),
  lastSeen: z.string(),
  expires: z.string(),
});

export const hostSettingsSchema = z.object({
  mode: z.enum(NETWORK_MODES).default('offline'),
  port: z.number().int().min(1024).max(65_535).default(DEFAULT_HOST_PORT),
  /** scrypt hash of the sign-in password; null until one is set. */
  passwordHash: z.string().nullable().default(null),
  /** `self-signed`: a certificate made on this computer; `own`: certFile/keyFile. */
  https: z.enum(['off', 'self-signed', 'own']).default('off'),
  certFile: z.string().nullable().default(null),
  keyFile: z.string().nullable().default(null),
  /** Internet mode through a reverse proxy on this computer: plain HTTP, loopback only. */
  behindProxy: z.boolean().default(false),
  sessions: z.array(hostSessionSchema).default([]),
});

export const appSettingsSchema = z.object({
  appearance: appearanceSchema.default(appearanceSchema.parse({})),
  recentWorlds: z.array(recentWorldSchema).default([]),
  lastWorldPath: z.string().nullable().default(null),
  host: hostSettingsSchema.default(hostSettingsSchema.parse({})),
});

export type Appearance = z.infer<typeof appearanceSchema>;
export type AppSettings = z.infer<typeof appSettingsSchema>;
export type HostSettings = z.infer<typeof hostSettingsSchema>;
export type HostSession = z.infer<typeof hostSessionSchema>;

/** What the Network settings may change (the password and sessions have their own calls). */
export const updateHostInput = z.object({
  mode: z.enum(NETWORK_MODES).optional(),
  port: z.number().int().min(1024).max(65_535).optional(),
  https: z.enum(['off', 'self-signed', 'own']).optional(),
  certFile: z.string().trim().min(1).nullable().optional(),
  keyFile: z.string().trim().min(1).nullable().optional(),
  behindProxy: z.boolean().optional(),
});
export type UpdateHostInput = z.infer<typeof updateHostInput>;

export const setHostPasswordInput = z.object({
  password: z.string().min(8, 'Use at least 8 characters').max(200),
});

/** The Network settings as the desktop window sees them (no secrets). */
export interface HostStatus {
  mode: NetworkMode;
  port: number;
  https: HostSettings['https'];
  certFile: string | null;
  keyFile: string | null;
  behindProxy: boolean;
  hasPassword: boolean;
  /** Is the network listener up? False with an error when it could not start. */
  running: boolean;
  error: string | null;
  /** Addresses other devices can type in. */
  urls: string[];
  /** Signed-in devices (ids are hashes, usable only to sign a device out). */
  sessions: HostSession[];
}

/** Who the page is talking to the server as. */
export interface SessionInfo {
  /** A browser on another device (true), or the app's own window. */
  remote: boolean;
  signedIn: boolean;
  /** Remote only: the host has a password, so signing in is possible. */
  canSignIn?: boolean;
}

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
