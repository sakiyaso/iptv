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
`;

export function openDatabase(filename: string): Db {
  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}
