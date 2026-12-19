import type { Db } from "./db.js";

export const HISTORY_CAP = 500;

export interface MediaItem {
  itemKey: string;
  kind: "radio" | "tv";
  title: string;
  streamUrl: string;
  logoUrl: string | null;
}

export interface FavouriteEntry extends MediaItem {
  createdAt: string;
}

export interface HistoryEntry extends MediaItem {
  id: number;
  playedAt: string;
}

interface ItemRow {
  item_key: string;
  kind: "radio" | "tv";
  title: string;
  stream_url: string;
  logo_url: string | null;
}

interface FavouriteRow extends ItemRow {
  created_at: string;
}

interface HistoryRow extends ItemRow {
  id: number;
  played_at: string;
}

function toItem(row: ItemRow): MediaItem {
  return {
    itemKey: row.item_key,
    kind: row.kind,
    title: row.title,
    streamUrl: row.stream_url,
    logoUrl: row.logo_url,
  };
}

/** Adds the item to favourites, or removes it if already present. Returns true when it is now a favourite. */
export function toggleFavourite(db: Db, item: MediaItem, now: string): boolean {
  return db.transaction((): boolean => {
    const existing = db
      .prepare("SELECT item_key FROM favourites WHERE item_key = ?")
      .get(item.itemKey);

    if (existing !== undefined) {
      db.prepare("DELETE FROM favourites WHERE item_key = ?").run(item.itemKey);
      return false;
    }

    db.prepare(
      `INSERT INTO favourites (item_key, kind, title, stream_url, logo_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(item.itemKey, item.kind, item.title, item.streamUrl, item.logoUrl, now);
    return true;
  })();
}

export function listFavourites(db: Db): FavouriteEntry[] {
  const rows = db
    .prepare(
      `SELECT item_key, kind, title, stream_url, logo_url, created_at
       FROM favourites
       ORDER BY created_at DESC, item_key ASC`,
    )
    .all() as FavouriteRow[];

  return rows.map((row) => ({ ...toItem(row), createdAt: row.created_at }));
}

/** Records a play and trims the history to HISTORY_CAP entries, keeping the newest. */
export function recordPlay(db: Db, item: MediaItem, playedAt: string): void {
  db.transaction(() => {
    db.prepare(
      `INSERT INTO history (item_key, kind, title, stream_url, logo_url, played_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(item.itemKey, item.kind, item.title, item.streamUrl, item.logoUrl, playedAt);

    db.prepare(
      `DELETE FROM history
       WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT ?)`,
    ).run(HISTORY_CAP);
  })();
}

export function listHistory(db: Db, limit: number = HISTORY_CAP): HistoryEntry[] {
  const rows = db
    .prepare(
      `SELECT id, item_key, kind, title, stream_url, logo_url, played_at
       FROM history
       ORDER BY id DESC
       LIMIT ?`,
    )
    .all(limit) as HistoryRow[];

  return rows.map((row) => ({ ...toItem(row), id: row.id, playedAt: row.played_at }));
}

export function clearHistory(db: Db): void {
  db.prepare("DELETE FROM history").run();
}
