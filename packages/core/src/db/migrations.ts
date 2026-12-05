/**
 * Schema migrations, applied in order. Never edit a released migration: add a new one.
 * Conventions: UUID text ids, ISO-8601 UTC timestamps, JSON stored as TEXT.
 */
export const MIGRATIONS: string[] = [
  // 1: worlds, manuscript, codex
  `
  CREATE TABLE world (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    genre TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE book (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    synopsis TEXT NOT NULL DEFAULT '',
    word_goal INTEGER,
    deadline TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE chapter (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL REFERENCES book(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX chapter_book ON chapter(book_id, position);

  CREATE TABLE entry_template (
    type TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    plural TEXT NOT NULL,
    shape TEXT NOT NULL,
    fields TEXT NOT NULL DEFAULT '[]',
    nestable INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL,
    built_in INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE entry (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL REFERENCES entry_template(type) ON UPDATE CASCADE,
    name TEXT NOT NULL,
    aliases TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL DEFAULT '',
    fields TEXT NOT NULL DEFAULT '{}',
    image TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    parent_id TEXT REFERENCES entry(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX entry_type ON entry(type, name);
  CREATE INDEX entry_parent ON entry(parent_id);

  CREATE TABLE scene (
    id TEXT PRIMARY KEY,
    chapter_id TEXT NOT NULL REFERENCES chapter(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    content TEXT,
    text TEXT NOT NULL DEFAULT '',
    word_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',
    pov_entry_id TEXT REFERENCES entry(id) ON DELETE SET NULL,
    synopsis TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX scene_chapter ON scene(chapter_id, position);

  CREATE TABLE relation (
    id TEXT PRIMARY KEY,
    from_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
    to_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX relation_from ON relation(from_id);
  CREATE INDEX relation_to ON relation(to_id);

  CREATE TABLE mention (
    scene_id TEXT NOT NULL REFERENCES scene(id) ON DELETE CASCADE,
    entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
    count INTEGER NOT NULL,
    PRIMARY KEY (scene_id, entry_id)
  );
  CREATE INDEX mention_entry ON mention(entry_id);

  -- Full-text search over entries and scenes, kept in sync by the repositories.
  CREATE VIRTUAL TABLE search USING fts5(
    kind UNINDEXED,
    ref_id UNINDEXED,
    title,
    body,
    tokenize = 'unicode61 remove_diacritics 2'
  );
  `,

  // 2: word goals and writing history
  `
  ALTER TABLE world ADD COLUMN daily_goal INTEGER;

  -- Net words written per local calendar day (deletions count against the day).
  CREATE TABLE writing_day (
    date TEXT PRIMARY KEY,
    words INTEGER NOT NULL DEFAULT 0
  );
  `,

  // 3: image maps with pins
  `
  CREATE TABLE map (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    image TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    -- The place this map shows, if any (a region, a city).
    entry_id TEXT REFERENCES entry(id) ON DELETE SET NULL,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE map_pin (
    id TEXT PRIMARY KEY,
    map_id TEXT NOT NULL REFERENCES map(id) ON DELETE CASCADE,
    entry_id TEXT REFERENCES entry(id) ON DELETE SET NULL,
    -- Opening this pin can lead to a more detailed map.
    child_map_id TEXT REFERENCES map(id) ON DELETE SET NULL,
    label TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    x REAL NOT NULL,
    y REAL NOT NULL,
    icon TEXT NOT NULL DEFAULT 'pin',
    color TEXT NOT NULL DEFAULT 'accent',
    layer TEXT NOT NULL DEFAULT 'Places',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX map_pin_map ON map_pin(map_id);
  CREATE INDEX map_pin_entry ON map_pin(entry_id);
  `,

  // 4: calendars for timelines (events themselves are codex entries)
  `
  CREATE TABLE calendar (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    def TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,

  // 5: world-wide settings for tools (economy reference currency, cost of living, ...)
  `
  CREATE TABLE world_data (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // 6: book details (front and back matter for exports), writing layout, unnumbered chapters
  `
  ALTER TABLE book ADD COLUMN details TEXT NOT NULL DEFAULT '{}';
  ALTER TABLE book ADD COLUMN layout TEXT NOT NULL DEFAULT 'novel';
  ALTER TABLE chapter ADD COLUMN numbered INTEGER NOT NULL DEFAULT 1;
  `,
  // 7: comments on manuscript text (the text they belong to carries a matching mark)
  `
  CREATE TABLE comment (
    id TEXT PRIMARY KEY,
    scene_id TEXT NOT NULL REFERENCES scene(id) ON DELETE CASCADE,
    quote TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    resolved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX comment_scene ON comment(scene_id, created_at);
  `,
  // 8: saved drafts of a book (frozen copies of its chapters and scenes)
  `
  CREATE TABLE book_draft (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL REFERENCES book(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'draft',
    note TEXT NOT NULL DEFAULT '',
    word_count INTEGER NOT NULL DEFAULT 0,
    snapshot TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX book_draft_book ON book_draft(book_id, created_at);
  `,
  // 9: brainstorms (idea boards, character workshops, book structures, scene cards)
  `
  CREATE TABLE brainstorm (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    subject_id TEXT,
    data TEXT NOT NULL DEFAULT '{}',
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX brainstorm_kind_subject ON brainstorm(kind, subject_id);
  `,
];
