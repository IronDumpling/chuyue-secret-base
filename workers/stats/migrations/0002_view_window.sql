-- A View now counts again 30 minutes after the visitor's last counted View, not once per day,
-- and views and reactions spend separate IP budgets (docs/adr/0004).

-- When each visitor's last View of an entry was counted; pruned once the 30 minutes are over.
DROP TABLE recent_views;
CREATE TABLE last_views (
  entry TEXT NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (entry, visitor)
) WITHOUT ROWID;

-- Writes per hashed IP per kind ('view' or 'reaction') per entry per UTC day; pruned to today and yesterday.
DROP TABLE ip_writes;
CREATE TABLE ip_writes (
  day TEXT NOT NULL, ip TEXT NOT NULL, kind TEXT NOT NULL, entry TEXT NOT NULL, n INTEGER NOT NULL,
  PRIMARY KEY (day, ip, kind, entry)
) WITHOUT ROWID;
