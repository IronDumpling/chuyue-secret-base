-- Reader data only. Author content stays in git (ADR 0004).

-- Total views per entry, kept forever.
CREATE TABLE view_totals (
  entry TEXT PRIMARY KEY,
  n     INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- One row per visitor per entry per UTC day; pruned to today and yesterday.
CREATE TABLE recent_views (
  day TEXT NOT NULL, entry TEXT NOT NULL, visitor TEXT NOT NULL,
  PRIMARY KEY (day, entry, visitor)
) WITHOUT ROWID;

-- One row is one visitor's one emoji on one entry; turning it off deletes the row.
CREATE TABLE reactions (
  entry TEXT NOT NULL, emoji TEXT NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (entry, emoji, visitor)
) WITHOUT ROWID;

-- Writes per hashed IP per entry per UTC day; pruned to today and yesterday.
CREATE TABLE ip_writes (
  day TEXT NOT NULL, ip TEXT NOT NULL, entry TEXT NOT NULL, n INTEGER NOT NULL,
  PRIMARY KEY (day, ip, entry)
) WITHOUT ROWID;
