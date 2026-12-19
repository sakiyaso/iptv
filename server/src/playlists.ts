import { createHash } from "node:crypto";
import type { Db } from "./db.js";
import { parseM3u, type M3uEntry } from "./m3u.js";

export type SectionMode = "auto" | "tv" | "radio";
export type Kind = "tv" | "radio";

export class EmptyPlaylistError extends Error {
  constructor() {
    super("The playlist has no playable entries");
    this.name = "EmptyPlaylistError";
  }
}

export interface PlaylistSummary {
  id: number;
  name: string;
  source: string;
  sectionMode: SectionMode;
  createdAt: string;
  tvCount: number;
  radioCount: number;
}

export interface ImportInput {
  name: string;
  source: string;
  sectionMode: SectionMode;
  text: string;
}

export interface ImportResult {
  playlist: PlaylistSummary;
  imported: number;
  skipped: number;
  truncated: boolean;
}

interface PlaylistRow {
  id: number;
  name: string;
  source: string;
  section_mode: SectionMode;
  created_at: string;
  tv_count: number | null;
  radio_count: number | null;
}

const RADIO_GROUP_PATTERN = /\bradio\b/i;

/**
 * Decides the section of one entry. A fixed playlist mode wins. In auto mode, the radio
 * attribute wins, then a radio group-title. Anything else is TV.
 */
export function classifyEntry(entry: M3uEntry, sectionMode: SectionMode): Kind {
  if (sectionMode !== "auto") {
    return sectionMode;
  }
  if (entry.radio === "true") {
    return "radio";
  }
  if (entry.radio === "false") {
    return "tv";
  }
  if (entry.groupTitle !== null && RADIO_GROUP_PATTERN.test(entry.groupTitle)) {
    return "radio";
  }
  return "tv";
}

function channelItemKey(playlistId: number, streamUrl: string): string {
  const digest = createHash("sha256").update(streamUrl).digest("hex").slice(0, 16);
  return `channel:${playlistId}:${digest}`;
}

export function importPlaylist(db: Db, input: ImportInput, now: string): ImportResult {
  const parsed = parseM3u(input.text);
  if (parsed.entries.length === 0) {
    throw new EmptyPlaylistError();
  }

  return db.transaction((): ImportResult => {
    const inserted = db
      .prepare("INSERT INTO playlists (name, source, section_mode, created_at) VALUES (?, ?, ?, ?)")
      .run(input.name, input.source, input.sectionMode, now);
    const playlistId = Number(inserted.lastInsertRowid);

    const insertChannel = db.prepare(
      `INSERT INTO channels
         (item_key, playlist_id, kind, title, stream_url, logo_url, group_title, tvg_id, tvg_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    let tvCount = 0;
    let radioCount = 0;
    for (const entry of parsed.entries) {
      const kind = classifyEntry(entry, input.sectionMode);
      insertChannel.run(
        channelItemKey(playlistId, entry.streamUrl),
        playlistId,
        kind,
        entry.title,
        entry.streamUrl,
        entry.tvgLogo,
        entry.groupTitle,
        entry.tvgId,
        entry.tvgName,
      );
      if (kind === "radio") {
        radioCount += 1;
      } else {
        tvCount += 1;
      }
    }

    return {
      playlist: {
        id: playlistId,
        name: input.name,
        source: input.source,
        sectionMode: input.sectionMode,
        createdAt: now,
        tvCount,
        radioCount,
      },
      imported: parsed.entries.length,
      skipped: parsed.skipped,
      truncated: parsed.truncated,
    };
  })();
}

export function listPlaylists(db: Db): PlaylistSummary[] {
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.source, p.section_mode, p.created_at,
              SUM(CASE WHEN c.kind = 'tv' THEN 1 ELSE 0 END) AS tv_count,
              SUM(CASE WHEN c.kind = 'radio' THEN 1 ELSE 0 END) AS radio_count
       FROM playlists p
       LEFT JOIN channels c ON c.playlist_id = p.id
       GROUP BY p.id
       ORDER BY p.id DESC`,
    )
    .all() as PlaylistRow[];

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    source: row.source,
    sectionMode: row.section_mode,
    createdAt: row.created_at,
    tvCount: row.tv_count ?? 0,
    radioCount: row.radio_count ?? 0,
  }));
}
