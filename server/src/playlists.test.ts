import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./db.js";
import { openDatabase } from "./db.js";
import type { M3uEntry } from "./m3u.js";
import { classifyEntry, EmptyPlaylistError, importPlaylist, listPlaylists } from "./playlists.js";

const CREATED_AT = "2026-01-01T00:00:00.000Z";

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
}

function entry(overrides: Partial<M3uEntry>): M3uEntry {
  return {
    title: "Entry",
    streamUrl: "https://example.com/a.m3u8",
    tvgId: null,
    tvgName: null,
    tvgLogo: null,
    groupTitle: null,
    radio: null,
    ...overrides,
  };
}

describe("classifyEntry", () => {
  it("uses the radio attribute before the group title", () => {
    expect(classifyEntry(entry({ radio: "true", groupTitle: "News" }), "auto")).toBe("radio");
    expect(classifyEntry(entry({ radio: "false", groupTitle: "Radio" }), "auto")).toBe("tv");
  });

  it("detects radio from the group title and defaults to TV", () => {
    expect(classifyEntry(entry({ groupTitle: "Radio NL" }), "auto")).toBe("radio");
    expect(classifyEntry(entry({ groupTitle: "Sport" }), "auto")).toBe("tv");
    expect(classifyEntry(entry({}), "auto")).toBe("tv");
  });

  it("ignores the heuristics when the playlist mode is fixed", () => {
    expect(classifyEntry(entry({ radio: "true" }), "tv")).toBe("tv");
    expect(classifyEntry(entry({ groupTitle: "Radio" }), "tv")).toBe("tv");
    expect(classifyEntry(entry({}), "radio")).toBe("radio");
  });
});

describe("importPlaylist and listPlaylists", () => {
  let db: Db;

  beforeEach(() => {
    db = openDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });

  it("splits a mixed playlist into radio and TV in auto mode", () => {
    const result = importPlaylist(
      db,
      { name: "Mixed", source: "file:mixed.m3u", sectionMode: "auto", text: fixture("mixed.m3u") },
      CREATED_AT,
    );

    expect(result).toEqual({
      playlist: {
        id: 1,
        name: "Mixed",
        source: "file:mixed.m3u",
        sectionMode: "auto",
        createdAt: CREATED_AT,
        tvCount: 2,
        radioCount: 2,
      },
      imported: 4,
      skipped: 0,
      truncated: false,
    });
  });

  it("puts every entry in one section when the mode is fixed", () => {
    const result = importPlaylist(
      db,
      {
        name: "Radio only",
        source: "file:mixed.m3u",
        sectionMode: "radio",
        text: fixture("mixed.m3u"),
      },
      CREATED_AT,
    );

    expect(result.playlist.radioCount).toBe(4);
    expect(result.playlist.tvCount).toBe(0);
  });

  it("rejects an empty playlist and stores nothing", () => {
    expect(() =>
      importPlaylist(
        db,
        {
          name: "Empty",
          source: "file:empty.m3u",
          sectionMode: "auto",
          text: fixture("empty.m3u"),
        },
        CREATED_AT,
      ),
    ).toThrow(EmptyPlaylistError);

    expect(listPlaylists(db)).toEqual([]);
  });

  it("lists playlists newest first with section counts", () => {
    importPlaylist(
      db,
      { name: "First", source: "file:valid.m3u", sectionMode: "auto", text: fixture("valid.m3u") },
      CREATED_AT,
    );
    importPlaylist(
      db,
      { name: "Second", source: "file:mixed.m3u", sectionMode: "auto", text: fixture("mixed.m3u") },
      CREATED_AT,
    );

    const playlists = listPlaylists(db);
    expect(playlists.map((playlist) => playlist.name)).toEqual(["Second", "First"]);
    expect(playlists[0]).toMatchObject({ tvCount: 2, radioCount: 2 });
    expect(playlists[1]).toMatchObject({ tvCount: 2, radioCount: 0 });
  });
});
