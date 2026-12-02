-- One row per Uro install. id is a random UUID made by the app; nothing in here identifies a person.
CREATE TABLE IF NOT EXISTS installs (
  id    TEXT PRIMARY KEY,
  first INTEGER NOT NULL,   -- first ping (ms)
  last  INTEGER NOT NULL,   -- latest ping (ms)
  v     TEXT NOT NULL,      -- Uro version
  os    TEXT NOT NULL       -- win32 | darwin | linux | other
);
CREATE INDEX IF NOT EXISTS installs_last ON installs(last);
