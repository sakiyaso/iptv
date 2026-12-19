import Database from "better-sqlite3";

export type Db = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS favourites (
  item_key TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('radio', 'tv')),
  title TEXT NOT NULL,
  stream_url TEXT NOT NULL,
  logo_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('radio', 'tv')),
  title TEXT NOT NULL,
  stream_url TEXT NOT NULL,
  logo_url TEXT,
  played_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  source TEXT NOT NULL,
  section_mode TEXT NOT NULL CHECK (section_mode IN ('auto', 'tv', 'radio')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS channels (
  item_key TEXT PRIMARY KEY NOT NULL,
  playlist_id INTEGER NOT NULL REFERENCES playlists (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('radio', 'tv')),
  title TEXT NOT NULL,
  stream_url TEXT NOT NULL,
  logo_url TEXT,
  group_title TEXT,
  tvg_id TEXT,
  tvg_name TEXT
);

CREATE INDEX IF NOT EXISTS channels_playlist_id ON channels (playlist_id);
`;

export function openDatabase(filename: string): Db {
  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}
