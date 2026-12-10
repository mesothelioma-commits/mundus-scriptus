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
- **No AI features, no accounts, no outbound connections** in the app itself. It is offline by
  default; it only listens on the network when the user turns on sharing (Network settings, or
  the windowless `server/src/cli.ts`). Sharing is a second Fastify server on the same `AppState`
  (`server/src/host`): password and session cookie, and browsers on other devices must never see
  or choose paths on the host (`app.access === 'remote'`; see `routes/worlds.ts`).
- **Every visual value is a theme token** (CSS variable in `tokens.css`). Components must not use
  raw colours or Tailwind's default palette, fonts or radii; a test enforces this.
- **Phones, tablets and foldables**: `ui/src/lib/layout.ts` (`useLayout`) gives `compact` (< 40rem:
  bottom tabs), `medium` (icon rail) or `expanded` (the desktop layout, which must not change),
  plus `short`, `touch` and `fold`. CSS has matching `touch:`, `short:` and `fold:` variants and
  `max-sm:`/`max-lg:` breakpoints. Side columns go through `SidePane` (a sheet on small screens),
  lists beside a detail through `ListPane`, overlays through `Sheet`; open things register with
  `useBackHandler` so the phone's Back closes them. Never hide an action behind hover alone (add
  `touch:` visibility), and check `desktop/e2e/mobile.spec.ts` (every area at phone, landscape,
  foldable and desktop sizes; screenshots in `test-results/mobile`).
- Codex-based tools (magic, timelines, economy, factions, ...) store their records as codex entries
  of built-in types, with tool-specific data in entry fields, rather than in separate tables.
- Internal `@wb/*` package names and storage keys are deliberately unchanged from the app's old
  name (Worldbuilder); renaming them would break existing installs.

## Before finishing a change

Run `pnpm typecheck`, `pnpm lint` and `pnpm test`. For UI changes, run `pnpm dev` and try the
feature in the app. `pnpm test:e2e` drives the real Electron app; `pnpm test:e2e:linux` does the
same on Linux (in Docker on Windows). The UI also runs in plain browsers on other devices
(`isRemote` in `ui/src/lib/api.ts`): no `window.wb`, and over plain HTTP no `crypto.randomUUID`
(polyfilled) or `navigator.clipboard`.
