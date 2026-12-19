import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_ENTRIES, parseM3u } from "./m3u.js";

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
}

describe("parseM3u", () => {
  it("parses a valid playlist with its attributes", () => {
    const result = parseM3u(fixture("valid.m3u"));

    expect(result.entries).toHaveLength(2);
    expect(result.skipped).toBe(0);
    expect(result.entries[0]).toEqual({
      title: "News One",
      streamUrl: "https://example.com/live/news.m3u8",
      tvgId: "news.one",
      tvgName: "News One",
      tvgLogo: "https://example.com/logo1.png",
      groupTitle: "News",
      radio: null,
    });
  });

  it("skips malformed lines and duplicates without failing", () => {
    const result = parseM3u(fixture("malformed.m3u"));

    expect(result.entries.map((entry) => entry.streamUrl)).toEqual([
      "https://example.com/ok.m3u8",
      "https://example.com/no-title.m3u8",
    ]);
    expect(result.entries[1]?.title).toBe("https://example.com/no-title.m3u8");
    expect(result.skipped).toBe(5);
    expect(result.truncated).toBe(false);
  });

  it("returns no entries for an empty playlist", () => {
    const result = parseM3u(fixture("empty.m3u"));

    expect(result.entries).toEqual([]);
    expect(result.skipped).toBe(0);
  });

  it("keeps radio and TV hints from a mixed playlist", () => {
    const result = parseM3u(fixture("mixed.m3u"));

    expect(result.entries.map((entry) => entry.title)).toEqual([
      "Radio One",
      "News One",
      "Jazz FM",
      "Sport Two",
    ]);
    expect(result.entries[0]?.groupTitle).toBe("Radio NL");
    expect(result.entries[2]?.radio).toBe("true");
  });

  it("does not split titles on commas inside quoted attributes", () => {
    const result = parseM3u('#EXTINF:-1 tvg-name="A, B",A, B\nhttps://example.com/a.m3u8\n');

    expect(result.entries[0]?.title).toBe("A, B");
    expect(result.entries[0]?.tvgName).toBe("A, B");
  });

  it("drops logo values that are not http(s) URLs", () => {
    const result = parseM3u(
      '#EXTINF:-1 tvg-logo="javascript:alert(1)",Title\nhttps://example.com/a.m3u8\n',
    );

    expect(result.entries[0]?.tvgLogo).toBeNull();
  });

  it("accepts a BOM and CRLF line endings", () => {
    const result = parseM3u("\uFEFF#EXTM3U\r\n#EXTINF:-1,Title\r\nhttps://example.com/a.m3u8\r\n");

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.title).toBe("Title");
  });

  it("stops at the entry cap and reports truncation", () => {
    const lines = ["#EXTM3U"];
    for (let i = 0; i < MAX_ENTRIES + 10; i += 1) {
      lines.push(`https://example.com/stream-${i}.m3u8`);
    }

    const result = parseM3u(lines.join("\n"));

    expect(result.entries).toHaveLength(MAX_ENTRIES);
    expect(result.truncated).toBe(true);
  });
});
