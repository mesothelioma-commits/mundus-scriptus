// Browser-safe exports: no Node APIs. The UI imports from `@wb/core/shared`.
export * from './types.js';
export * from './schemas.js';
export * from './genres.js';
export * from './settings.js';
export * from './theme/tokens.js';
export * from './theme/presets.js';
export { countWords } from './text/wordCount.js';
export * from './text/names.js';
export * from './text/docToHtml.js';
export * from './magic.js';
export * from './timeline.js';
export * from './economy.js';
export * from './government.js';
export * from './settlement.js';
export * from './technology.js';
export * from './book.js';
export * from './tools.js';
export * from './drafts.js';
export * from './factions.js';
export * from './family.js';
export * from './highlights.js';
export * from './brainstorm/index.js';

export const APP_NAME = 'Mundus Scriptus';
