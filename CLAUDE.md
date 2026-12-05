# Mundus Scriptus: notes for AI coding assistants

Local-first Electron app for writing novels and worldbuilding. pnpm monorepo; see README.md for
features, layout and commands.

## Layout

- `packages/core`: all data logic. SQLite via Node's built-in `node:sqlite` (no native modules).
  `src/db/migrations.ts` holds the schema; `src/repos` the queries; `src/shared` is browser-safe
  code also used by the UI (genre packs, tools, highlights, brainstorm content).
- `packages/server`: Fastify HTTP API over core.
- `packages/ui`: React + Vite + Tailwind. Features live in `src/features/<name>`; theme tokens in
  `src/theme/tokens.css`.
- `packages/desktop`: Electron shell, installer config (`package.json` `build`,
  `build/installer.nsh`).

## Rules

- **Never lose user data.** Schema changes go in a new migration appended to
  `packages/core/src/db/migrations.ts`; never edit or reorder old ones. Old worlds must open and
  upgrade (the app backs up a world before migrating; see `upgrade.test.ts`).
- **No network, no accounts, no AI features** in the app itself.
- **Every visual value is a theme token** (CSS variable in `tokens.css`). Components must not use
  raw colours or Tailwind's default palette, fonts or radii; a test enforces this.
- Codex-based tools (magic, timelines, economy, factions, ...) store their records as codex entries
  of built-in types, with tool-specific data in entry fields, rather than in separate tables.
- Internal `@wb/*` package names and storage keys are deliberately unchanged from the app's old
  name (Worldbuilder); renaming them would break existing installs.

## Before finishing a change

Run `pnpm typecheck`, `pnpm lint` and `pnpm test`. For UI changes, run `pnpm dev` and try the
feature in the app. `pnpm test:e2e` drives the real Electron app.
