import type { Db } from "./db.js";

export interface ChannelQuery {
  q: string | undefined;
  kind: "tv" | "radio" | undefined;
  group: string | undefined;
  playlistId: number | undefined;
  limit: number;
}

export interface ChannelEntry {
  itemKey: string;
  kind: "tv" | "radio";
  title: string;
  streamUrl: string;
  logoUrl: string | null;
  groupTitle: string | null;
  playlistId: number;
  playlistName: string;
}

interface ChannelRow {
  item_key: string;
  kind: "tv" | "radio";
  title: string;
  stream_url: string;
  logo_url: string | null;
  group_title: string | null;
  playlist_id: number;
  playlist_name: string;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Lists channels and radio stations from imported playlists, sorted by title. All values are bound as parameters. */
export function listChannels(db: Db, query: ChannelQuery): ChannelEntry[] {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (query.kind !== undefined) {
    conditions.push("c.kind = ?");
    params.push(query.kind);
  }
  if (query.playlistId !== undefined) {
    conditions.push("c.playlist_id = ?");
    params.push(query.playlistId);
  }
  if (query.group !== undefined) {
    conditions.push("c.group_title = ?");
    params.push(query.group);
  }
  if (query.q !== undefined) {
    conditions.push("(c.title LIKE ? ESCAPE '\\' OR c.group_title LIKE ? ESCAPE '\\')");
    const pattern = `%${escapeLike(query.q)}%`;
    params.push(pattern, pattern);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT c.item_key, c.kind, c.title, c.stream_url, c.logo_url, c.group_title,
              c.playlist_id, p.name AS playlist_name
       FROM channels c
       JOIN playlists p ON p.id = c.playlist_id
       ${where}
       ORDER BY c.title COLLATE NOCASE ASC, c.item_key ASC
       LIMIT ?`,
    )
    .all(...params, query.limit) as ChannelRow[];

  return rows.map((row) => ({
    itemKey: row.item_key,
    kind: row.kind,
    title: row.title,
    streamUrl: row.stream_url,
    logoUrl: row.logo_url,
    groupTitle: row.group_title,
    playlistId: row.playlist_id,
    playlistName: row.playlist_name,
  }));
}
