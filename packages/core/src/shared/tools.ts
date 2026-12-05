import { z } from 'zod';
import { CURRENCY, TRADE_GOOD, TRADE_ROUTE } from './economy.js';
import { GOVERNMENT, OFFICE } from './government.js';
import { MAGIC_ABILITY, MAGIC_SCHOOL, MAGIC_SYSTEM } from './magic.js';
import { DISTRICT, ESTABLISHMENT } from './settlement.js';
import { TECHNOLOGY } from './technology.js';
import { TIMELINE_EVENT } from './timeline.js';
import { FACTION } from './factions.js';

/**
 * The world-building tools, and what each one adds to the codex. A world can switch tools off:
 * their entry types and fields then stay out of the way while writing and filling in entries.
 * Nothing is deleted; switching a tool back on brings everything back.
 */

export const TOOL_IDS = [
  'magic',
  'timeline',
  'economy',
  'government',
  'settlement',
  'technology',
  'factions',
  'family',
  'brainstorm',
] as const;
export type ToolId = (typeof TOOL_IDS)[number];

export const TOOL_LABELS: Record<ToolId, string> = {
  magic: 'Magic systems',
  timeline: 'Timelines',
  economy: 'Economy',
  government: 'Governments',
  settlement: 'Settlement builder',
  technology: 'Technology',
  factions: 'Factions',
  family: 'Family trees',
  brainstorm: 'Brainstorm',
};

/** Entry types each tool owns. */
export const TOOL_TYPES: Record<ToolId, string[]> = {
  magic: [MAGIC_SYSTEM, MAGIC_SCHOOL, MAGIC_ABILITY],
  timeline: [TIMELINE_EVENT],
  economy: [CURRENCY, TRADE_GOOD, TRADE_ROUTE],
  government: [GOVERNMENT, OFFICE],
  settlement: [DISTRICT, ESTABLISHMENT],
  technology: [TECHNOLOGY],
  factions: [FACTION],
  // Family links live on people; the tool owns no entry types of its own.
  family: [],
  brainstorm: [],
};

/** Fields on other entry types that belong to a tool, such as a fantasy character's magic. */
export const TOOL_FIELDS: Record<ToolId, { type: string; key: string }[]> = {
  magic: [{ type: 'character', key: 'magic' }],
  timeline: [],
  economy: [],
  government: [],
  settlement: [],
  technology: [],
  factions: [],
  family: [],
  brainstorm: [],
};

export const worldToolsSchema = z.object({
  disabled: z.array(z.enum(TOOL_IDS)).default([]),
});
export type WorldTools = z.infer<typeof worldToolsSchema>;

/** Entry types hidden because their tool is switched off. */
export function hiddenTypes(tools: WorldTools): Set<string> {
  return new Set(tools.disabled.flatMap((t) => TOOL_TYPES[t]));
}

/** Whether a template field is hidden because its tool is switched off. */
export function isHiddenField(tools: WorldTools, type: string, key: string): boolean {
  return tools.disabled.some((t) => TOOL_FIELDS[t].some((f) => f.type === type && f.key === key));
}
