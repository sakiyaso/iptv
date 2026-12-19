export const MAX_LINE_LENGTH = 4096;
export const MAX_ENTRIES = 50_000;
const MAX_TITLE_LENGTH = 200;
const EXTINF_PREFIX = "#EXTINF:";

export interface M3uEntry {
  title: string;
  streamUrl: string;
  tvgId: string | null;
  tvgName: string | null;
  tvgLogo: string | null;
  groupTitle: string | null;
  radio: string | null;
}

export interface M3uParseResult {
  entries: M3uEntry[];
  skipped: number;
  truncated: boolean;
}

interface ExtinfInfo {
  title: string;
  attributes: Map<string, string>;
}

const ATTRIBUTE_PATTERN = /([A-Za-z0-9_-]+)="([^"]*)"/g;

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Splits the EXTINF payload at the first comma that is not inside double quotes. */
function splitExtinf(payload: string): { attributeText: string; title: string } {
  let inQuotes = false;
  for (let i = 0; i < payload.length; i += 1) {
    const char = payload.charAt(i);
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      return { attributeText: payload.slice(0, i), title: payload.slice(i + 1).trim() };
    }
  }
  return { attributeText: payload, title: "" };
}

function parseExtinf(line: string): ExtinfInfo {
  const { attributeText, title } = splitExtinf(line.slice(EXTINF_PREFIX.length));
  const attributes = new Map<string, string>();
  for (const match of attributeText.matchAll(ATTRIBUTE_PATTERN)) {
    const key = (match[1] ?? "").toLowerCase();
    if (key !== "" && !attributes.has(key)) {
      attributes.set(key, (match[2] ?? "").trim());
    }
  }
  return { title, attributes };
}

function toEntry(info: ExtinfInfo | null, streamUrl: string): M3uEntry {
  const attribute = (key: string): string | null => {
    const value = info?.attributes.get(key);
    return value === undefined || value === "" ? null : value;
  };

  const logo = attribute("tvg-logo");
  const rawTitle = info?.title || attribute("tvg-name") || streamUrl;

  return {
    title: rawTitle.slice(0, MAX_TITLE_LENGTH),
    streamUrl,
    tvgId: attribute("tvg-id"),
    tvgName: attribute("tvg-name"),
    tvgLogo: logo !== null && isHttpUrl(logo) ? logo : null,
    groupTitle: attribute("group-title"),
    radio: attribute("radio"),
  };
}

/**
 * Parses M3U text. Malformed lines, non-http(s) URLs and duplicate stream URLs are
 * counted in `skipped` instead of failing the whole playlist.
 */
export function parseM3u(text: string): M3uParseResult {
  const entries: M3uEntry[] = [];
  const seenUrls = new Set<string>();
  let skipped = 0;
  let truncated = false;
  let pending: ExtinfInfo | null = null;

  for (const rawLine of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "") {
      continue;
    }

    if (line.startsWith(EXTINF_PREFIX)) {
      if (pending !== null) {
        skipped += 1;
      }
      pending = parseExtinf(line);
      continue;
    }

    if (line.startsWith("#")) {
      continue;
    }

    const info: ExtinfInfo | null = pending;
    pending = null;

    if (line.length > MAX_LINE_LENGTH || !isHttpUrl(line) || seenUrls.has(line)) {
      skipped += 1;
      continue;
    }

    if (entries.length >= MAX_ENTRIES) {
      truncated = true;
      break;
    }

    seenUrls.add(line);
    entries.push(toEntry(info, line));
  }

  if (pending !== null) {
    skipped += 1;
  }

  return { entries, skipped, truncated };
}
