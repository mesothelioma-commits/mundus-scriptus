# Mundus Scriptus

A local-first desktop app for writing novels and building the worlds they happen in. No
accounts, no cloud, no AI: everything stays in a folder on your computer.

> **This app is AI-generated.** All of its code, tests and documentation were written by an AI,
> Anthropic's Claude, working in [Claude Code](https://claude.com/claude-code). The person who
> publishes this repository decided what the app should do, tested it and gave feedback, but did
> not write any of the code and takes no credit for any of the programming. (The app itself
> contains no AI features and never connects anywhere by itself; it only listens on your network
> if you turn on sharing.) See [Change it with an AI](#change-it-with-an-ai) to adapt it the same
> way.

![Writing a scene: the binder of chapters and scenes, the manuscript with character and place names underlined, and the codex panel listing everyone in the scene](docs/screenshots/writing.png)

## Download

All downloads are on the
[latest release](https://github.com/mesothelioma-commits/mundus-scriptus/releases/latest) page,
under **Assets**. To build it yourself instead, see [Commands](#commands).

### Windows

Download `Mundus Scriptus Setup <version>.exe` and run it.

The installer isn't code-signed, so Windows SmartScreen may say it "protected your PC". Click
**More info**, then **Run anyway**. Installing a newer version over an older one keeps your worlds
and settings, including from the app's old name, Worldbuilder.

### Linux (64-bit)

| Your system                               | Download                                    | How to install                                                                                                          |
| ----------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Any distro, including Bazzite and SteamOS | `mundus-scriptus-<version>-x86_64.AppImage` | Open it with [Gear Lever](https://flathub.org/apps/it.mijorus.gearlever), or make it executable (`chmod +x`) and run it |
| Ubuntu, Debian, Linux Mint, Pop!_OS       | `mundus-scriptus-<version>-amd64.deb`       | `sudo apt install ./mundus-scriptus-<version>-amd64.deb`                                                                |
| Fedora, openSUSE                          | `mundus-scriptus-<version>-x86_64.rpm`      | `sudo dnf install ./mundus-scriptus-<version>-x86_64.rpm`                                                               |
| Anything else                             | `mundus-scriptus-<version>-x64.tar.gz`      | Unpack it and run `mundus-scriptus` inside                                                                              |

If something goes wrong:

- **The AppImage won't start, mentioning FUSE**: install FUSE 2 (`sudo apt install libfuse2t64` on
  Ubuntu 24.04 and later, `libfuse2` on older versions), or run it with `--appimage-extract-and-run`.
- **The AppImage closes at once on Ubuntu 24.04 or later** (an error about the sandbox or
  `chrome-sandbox`): Ubuntu's AppArmor blocks the sandbox that AppImages use. Install the `.deb`
  instead, which sets this up for you.
- **Wayland and X11**: the app runs natively on Wayland. If the window misbehaves, start it with
  `--ozone-platform=x11` and please [open an issue](https://github.com/mesothelioma-commits/mundus-scriptus/issues)
  saying what happened and which desktop you use.

Worlds go in `~/Documents/Mundus Scriptus` and settings in `~/.config/Mundus Scriptus`. Spelling
is checked with US or UK English dictionaries that ship with the app (chosen from your system
language), so nothing is downloaded.

## Sharing on the network

Mundus Scriptus can let your other devices (a laptop, a tablet, a phone) use it in their web
browser while the computer with your worlds has it open. Your worlds stay on that computer; the
other devices sign in with a password. The app never connects anywhere by itself, and it starts
**Offline** until you change it.

Open **Network** in the sidebar (or **Network sharing** on the start screen):

1. Set a password.
2. Choose who can use the app:
   - **Offline**: only this computer (how it has always worked).
   - **Home network**: devices on the same network, or on your own VPN such as Tailscale.
     Devices with addresses outside private networks are turned away.
   - **Internet**: any device that can reach this computer. This needs HTTPS. Mundus Scriptus
     doesn't open ports on your router: forward the port yourself, or use a tunnel (Tailscale,
     Cloudflare Tunnel) or a reverse proxy (tick "Behind a reverse proxy").
3. On the other device, open the address shown (or scan the QR code) and sign in.

You can switch between the three at any time; Offline cuts other devices off at once. The
Network page lists signed-in devices and can sign them out. Changing the password signs every
device out.

- **HTTPS**: "Made on this computer" encrypts the connection with a certificate created by the
  app. Browsers warn about it once, because nobody vouches for it; choose to continue. You can
  also use your own certificate files.
- **Firewall**: Windows asks the first time the app shares itself. On Linux, open the port
  (47822 by default) in `ufw` or `firewalld`.
- **Two devices at once**: both see the same open world, and changes on one appear on the other
  within a few seconds. If both change the same scene, the second save is stopped and asks which
  version to keep. The other version is saved as a backup draft of the book, so neither is lost.
  If one device opens a different world, the other follows it.
- Other devices never see or choose folders on the shared computer. Opening a folder, showing a
  world's folder and network settings stay on the computer itself. PDF export opens the
  browser's print dialog (choose "Save as PDF").

### On phones, tablets and foldables

The app rearranges itself for the screen it's on:

- **Phones held upright**: tabs along the bottom (Manuscript, Codex, Tools, Maps, More) and a
  bar on top with the world menu. The binder slides in from the left; the reference panel, a
  tool's details and dialogs rise from the bottom. While you type, the tabs step aside for the
  keyboard. The phone's Back button closes what's open before it leaves the app.
- **Phones on their side and opened foldables**: a slim icon rail on the left, and a lower
  toolbar so there's room to write.
- **Foldables opened flat** (when the browser reports the fold): writing or the tool on one
  screen, the reference panel or details on the other, split at the hinge.
- **Touch**: bigger tap targets, a ⋯ button on cards that have a right-click menu, pinch to zoom
  the timeline and family tree, and "Move to previous/next chapter" in a scene's menu where
  dragging isn't practical.

On a computer the layout is as before; a narrow window gets the same small-screen layouts.

### Without a window (home server, NAS, Docker)

`pnpm build:host` builds a version that shares the app with no window, for a computer nobody
sits at. It needs Node 22.5 or later:

```sh
pnpm build:host
MS_PASSWORD='a long password' node packages/server/dist/cli.cjs --data ~/mundus
```

Or with Docker:

```sh
docker build -t mundus-scriptus .
docker run -d --name mundus --network host -v mundus-data:/data \
  -e MS_PASSWORD='a long password' mundus-scriptus
```

`node packages/server/dist/cli.cjs --help` lists the options (mode, port, HTTPS, certificate
files, reverse proxy), which can also be given as environment variables. Use `--network host` with
Docker: with `-p` port mapping, Docker may show every browser as coming from its own private
address, so home network mode couldn't turn away outside devices.

## Screenshots

The world and story shown are a made-up demo.

|                                                                                                                   |                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| ![Codex of characters shown as cards](docs/screenshots/codex.png)                                                 | ![A character's codex entry with appearance, personality and other fields](docs/screenshots/character.png) |
| **Codex**: every character, place and faction, with your own types and fields                                     | **Entries**: the full character sheet, linked to places and factions                                       |
| ![Magic system schools drawn as a graph of opposing and complementary schools](docs/screenshots/magic-system.png) | ![A family tree across three generations](docs/screenshots/family-tree.png)                                |
| **Magic systems**: schools, sources, spells, rules and a consistency check                                        | **Family trees**: parents, partners and children, drawn as each family's tree                              |
| ![Technology tree showing which inventions need which](docs/screenshots/technology.png)                           | ![The Tools page listing every worldbuilding tool](docs/screenshots/tools.png)                             |
| **Technology**: tech trees by era, and who has what                                                               | **Tools**: magic, timelines, economy, governments, settlements, factions and more                          |

![The writing screen in a dark theme](docs/screenshots/writing-dark.png)

**Themes**: light and dark presets, or set every font, size and colour yourself.

## What it does

- **Bookshelf**: the Manuscript area opens on every book in the world, shown by its cover (or a
  plain typeset one until you add a cover), with a button to carry on where you left off. Click a
  book to write in it; **All books** at the top of the binder comes back here.
- **Manuscript**: books, chapters and scenes in a binder you can drag to reorder; a rich-text
  editor with smart quotes, find and replace, autosave and live word counts. A world can hold
  one book or a whole series. Chapters and scenes are numbered by their place ("Chapter 3 · The
  Race"), so titles are optional; prologues and epilogues can go unnumbered. One **Format** menu
  styles the selected text (no indent, chapter opening in small caps, headings, block quote,
  epigraph, letter, verse, attribution, scene break) and lays out the whole book's writing space
  (Novel, Standard manuscript, Block paragraphs, or your Appearance settings) at the width you
  choose, up to the whole window. Select text and choose **Comment** (Ctrl+Alt+M) to leave
  yourself a note; comments sit in the side panel's Comments tab, for one scene or the whole
  manuscript, can be resolved or deleted, and never appear in exports.
- **Drafts**: the small **Draft** chip beside a book's title saves the book as it stands
  (**Start a new draft** or **Save as final version**) and you keep writing in the same place;
  saved drafts stay out of the binder. **Browse saved drafts** (or a scene's **Earlier
  versions**) reads them and copies a scene or chapter back, saving an automatic copy first.
  Exports take the current draft, any saved one, or chapters mixed from several.
- **Codex**: characters, places, factions, items and any types you invent, each with its own
  fields (every genre, Blank included, gives characters the full set: appearance, personality,
  wants, fears, backstory and more). Right-click a card to open or delete it. Genre packs (fantasy, science fiction, contemporary, blank) set the starting types.
  Entries nest (city in region), relate to each other, and have photos (shown on the entry and
  across the top of its card; click the picture badge or drop an image on the entry).
- **Referencing while you write**: type `@` to link an entry; known names and aliases are
  underlined as you type; hover for a card; select text to create or link an entry; a side panel
  searches the codex, keeps pins and lists everything in the current scene. Each entry shows
  every scene it appears in.
- **Word goals**: daily goal, per-book target with deadline and pace, session count, streak and a
  30-day chart.
- **Magic systems**: hard/soft scale, sources of power, schools mapped as a graph (opposes,
  complements, requires), spells and abilities, rules and laws with consequences, practitioners
  and institutions, and a consistency check for gaps that become plot holes. Four archetypes to
  start from. Every part is a codex entry, so it can be mentioned while writing.
- **Timelines**: your own calendars (month names and lengths, eras, alignment between
  calendars), events with exact or approximate dates, lanes, participants, places and the
  scenes that tell them; a zoomable timeline, a chronological list, a per-character filter, and
  a continuity check (acting before birth or after death, two places at once, scenes told out of
  story order). Events are codex entries, and entry pages show each character's life in order.
- **Economy**: currencies with their own coins and exchange rates, a converter, a cost-of-living
  table pre-filled for the genre, trade goods with base prices and local prices (a region's
  price carries down to its towns), a prices-by-place grid, trade routes (drawn on maps when both
  ends are pinned) and a consistency check. Currencies, goods and routes are codex entries.
- **Governments**: forms of rule (feudal monarchy, republic, theocracy, council, empire), an
  organization chart of offices, office holders over time with dates, the line of succession,
  laws, and a consistency check (vacant offices, overlapping terms, people serving after their
  timeline death, dead heirs). Place pages show who rules them; character pages show offices held.
- **Settlement builder**: population and the size it implies, population groups, residents
  (characters whose home is inside), districts and establishments as nested codex entries, a
  services checklist for the genre with "typical for its size" business counts, local prices and
  trade routes, who rules it, and a consistency check.
- **Technology**: a tech tree laid out by prerequisites (drag to connect), editable eras per world,
  a by-era view, a who-has-what grid, discovery dates in the timeline calendar, optional starter
  trees per genre, and a check for loops, anachronisms and holders missing prerequisites.
- **Factions**: houses, guilds, faiths, armies, nations and peoples, with sub-factions. Members
  have a role or rank and a status (active, former, secret, exiled, deceased); people who list a
  faction among their affiliations show up too. A relations grid sets how every pair of factions
  stands (allied to at war, overlord and vassal), kept in step on both sides.
- **Family trees**: parents (birth, adoptive, step, foster), partners (married, divorced and so on)
  and children, drawn generation by generation with partners side by side and children under
  their parents. Siblings and half-siblings are worked out for you. Add relatives from the tree
  or make new characters on the spot; each character's page lists their family and factions.
- **Tools in use**: each world can switch tools off on the Tools page. A switched-off tool's entry
  types (magic systems, schools, spells…), fields and entry-page sections stay out of the codex,
  pickers and @-suggestions. Nothing is deleted; switching it back on restores everything.
- **Maps**: upload any image, pin codex entries with symbols, colors and layers, and click
  through to more detailed maps.
- **Export**: books as EPUB, print-ready PDF or Word (.docx), typeset as novels: chapter headings
  ("Chapter One" and the title), small-caps or drop-cap openings, scene breaks. **Book details**
  fill in the title page, copyright page (year, holder, rights, fiction disclaimer, ISBN,
  publisher, edition and date, credits), dedication, epigraph, contents, acknowledgments, about
  the author, also-by and the cover, which is the first page of EPUB, PDF and Word (book layout)
  exports. PDFs have trim sizes, mirrored margins, running heads and
  page numbers. Word exports come in Standard Manuscript Format (for agents and editors) or as a
  book layout. The codex exports as Markdown; the whole world as a `.worldzip` archive.
- **Appearance**: every color, font, size, spacing step, corner radius, card size and panel width
  is adjustable. Six preset themes (three light, three dark), your own saved themes, light/dark/
  system mode, contrast warnings, theme import and export. The style guide is at `/design`.

## Layout

```
packages/
  core/     data model, SQLite (node:sqlite) schema and migrations, repositories, search,
            name matching, export (EPUB, Markdown, world archives). `core/shared` is browser-safe.
  server/   Fastify API over core; serves the built UI and world images
  ui/       React + Vite + Tailwind front end (TipTap editor, React Flow, Leaflet)
  desktop/  Electron shell: starts the server on 127.0.0.1, opens the UI, native dialogs, PDF
```

The UI talks to the server over HTTP with a per-launch token handed over by the preload script.
Network sharing runs a second server on the same data (`server/src/host`), where browsers sign
in with a password and a session cookie; `server/src/cli.ts` runs that alone, with no window.

Each world is a folder, `<Name>.world/`, with `world.sqlite` and an `assets/` folder. Copying
the folder is a complete backup. New worlds go in `Documents/Mundus Scriptus` by default. When a
newer version of the app changes the database, it first saves a copy of the world as it was in
`<Name>.world/backups/`.

## Commands

| Command               | What it does                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `pnpm install`        | Install dependencies                                                                                      |
| `pnpm dev`            | Run the app with hot reload (Vite + Electron)                                                             |
| `pnpm test`           | Unit and API tests (Vitest)                                                                               |
| `pnpm test:e2e`       | Build, then drive the real Electron app end to end                                                        |
| `pnpm test:e2e:linux` | The same on Linux under a virtual display (on Windows, in Docker); `-- --packaged` tests the packaged app |
| `pnpm screenshots`    | Build, then retake the README screenshots in `docs/screenshots` from a demo world                         |
| `pnpm typecheck`      | Type-check every package                                                                                  |
| `pnpm lint`           | ESLint                                                                                                    |
| `pnpm build`          | Production build into `packages/desktop/dist`                                                             |
| `pnpm dist`           | Windows installer in `packages/desktop/release`                                                           |
| `pnpm build:host`     | The windowless network version: `packages/server/dist/cli.cjs` plus the pages in `packages/ui/dist`       |
| `pnpm dist:linux`     | Linux AppImage, .deb, .rpm and .tar.gz in `packages/desktop/release` (on Windows, builds in Docker)       |

The installer removes any older Mundus Scriptus before installing, wherever it was installed and
whether it was installed for one user or for everyone (`packages/desktop/build/installer.nsh`
covers the per-user-over-per-machine case electron-builder skips). It also removes the app under
its old name, Worldbuilder (appId `app.worldbuilder.desktop`). Upgrading or uninstalling never
touches worlds (in Documents) or settings (in `AppData/Roaming/Mundus Scriptus`).

The app was called Worldbuilder until 0.10.0. On first start, Mundus Scriptus copies the old
settings and page storage from `AppData/Roaming/@wb/desktop` (the old folder is left as it was)
and renames `Documents/Worldbuilder` to `Documents/Mundus Scriptus`, pointing remembered worlds
at the new place. If the folder can't be renamed (a file in it is open), the old folder stays in
use and it tries again next start. World archives exported as Worldbuilder still import.

The icon is `packages/desktop/build/icon.svg`, rendered to `icon.ico` (16–256 px) and `icon.png`;
replace those files to change it. The app's server listens on a fixed
local port (47821, or `WB_PORT`) so the page's own storage (open scene, pins, panel layout)
survives restarts and upgrades; if the port is taken it falls back to any free port.
Bump `version` in `packages/desktop/package.json` before each release so Windows shows the right
version in Settings > Apps.

To test the packaged app instead of the build, set `WB_E2E_EXE` to
`packages/desktop/release/win-unpacked/Mundus Scriptus.exe` and run `pnpm --filter @wb/desktop e2e`.

Tests never touch real data: `WB_DATA_DIR` and `WB_WORLDS_DIR` redirect settings and worlds, and
`WB_PDF_PATH` skips the PDF save dialog.

## Notes

- TypeScript is pinned to 6.x until typescript-eslint supports TypeScript 7.
- SQLite comes from Node's built-in `node:sqlite` (with FTS5), so there is no native module to
  rebuild for Electron. All SQL lives in `core`, so a Postgres adapter can replace it later.
- The packaged app bundles all JavaScript into `dist/main.cjs` and ships no `node_modules`.
- A test (`ui/src/theme/no-hardcoded-styles.test.ts`) fails if a component uses raw colors or
  Tailwind's default palette, fonts or radii instead of theme tokens.

## Change it with an AI

Mundus Scriptus was built by describing features in plain English to an AI coding assistant, and
you can change it the same way, with no programming experience needed.

1. **Install the tools** (once): [Git](https://git-scm.com/downloads),
   [Node.js](https://nodejs.org) 22.5 or newer, and pnpm (`npm install -g pnpm` in a terminal).
2. **Get your own copy**: click **Fork** at the top of this page, then download your fork:
   `git clone https://github.com/<your-username>/mundus-scriptus.git`
3. **Open it in an AI coding assistant** that can read and edit files and run commands, such as
   [Claude Code](https://claude.com/claude-code) (others work too). Start it inside the
   `mundus-scriptus` folder. It reads [`CLAUDE.md`](CLAUDE.md), which explains how the project is
   organised and the rules to keep.
4. **Describe what you want**, as specifically as you can, for example:
   - "Add a 'Ships' type to the codex with fields for crew, tonnage and home port."
   - "Make the default dark theme warmer and the editor font larger."
   - "Add an export to plain text, one file per chapter."

   Ask it to plan first if the change is large, and to run the tests when it's done.

5. **Try it**: `pnpm install` once, then `pnpm dev` opens the app with your changes.
6. **Make an installer**: `pnpm dist` builds `packages/desktop/release/Mundus Scriptus Setup
<version>.exe` on Windows; `pnpm dist:linux` builds the Linux packages (on Linux, or on Windows
   with Docker). Bump `version` in `packages/desktop/package.json` first.

Test changes on a copy of a world, not your only one (copying the `<Name>.world` folder is a full
backup). If you share your changed version, the GPL (below) requires you to share its source code
under the same license too.

## License

Copyright (C) 2026 Mesothelioma-Commits

Mundus Scriptus is free software: you can redistribute it and/or modify it under the terms of the
GNU General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. In short: you may use, fork, change and share it,
but anything you distribute that is built on it must also be released under the GPL with its
source code. See [LICENSE](LICENSE) for the full text.

It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the
implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
