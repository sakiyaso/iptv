import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./db.js";
import { openDatabase } from "./db.js";
import {
  HISTORY_CAP,
  listFavourites,
  listHistory,
  recordPlay,
  toggleFavourite,
} from "./library.js";

const tv = {
  itemKey: "tv:channel-1",
  kind: "tv" as const,
  title: "Channel One",
  streamUrl: "https://example.com/live/index.m3u8",
  logoUrl: "https://example.com/logo.png",
};

describe("toggleFavourite", () => {
  let db: Db;

  beforeEach(() => {
    db = openDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });

  it("adds the item the first time and removes it the second time", () => {
    expect(toggleFavourite(db, tv, "2026-01-01T00:00:00.000Z")).toBe(true);
    expect(listFavourites(db)).toHaveLength(1);

    expect(toggleFavourite(db, tv, "2026-01-02T00:00:00.000Z")).toBe(false);
    expect(listFavourites(db)).toHaveLength(0);
  });

  it("keeps logoUrl as null when none is given", () => {
    toggleFavourite(db, { ...tv, logoUrl: null }, "2026-01-01T00:00:00.000Z");
    expect(listFavourites(db)[0]?.logoUrl).toBeNull();
  });
});

describe("history cap", () => {
  let db: Db;

  beforeEach(() => {
    db = openDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });

  it("keeps only the newest HISTORY_CAP entries", () => {
    const total = HISTORY_CAP + 5;
    for (let i = 0; i < total; i += 1) {
      recordPlay(db, { ...tv, title: `Play ${i}` }, new Date(i * 1000).toISOString());
    }

    const entries = listHistory(db);
    expect(entries).toHaveLength(HISTORY_CAP);
    expect(entries[0]?.title).toBe(`Play ${total - 1}`);
    expect(entries[HISTORY_CAP - 1]?.title).toBe(`Play ${total - HISTORY_CAP}`);
  });
});
