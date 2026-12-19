import { useEffect, useState, type FormEvent } from "react";
import {
  errorMessage,
  getChannels,
  getPlaylists,
  importPlaylistFile,
  importPlaylistUrl,
  type ChannelEntry,
  type ChannelFilters,
  type ImportResult,
  type Kind,
  type PlaylistSummary,
  type SectionMode,
} from "../api";
import { MediaRow } from "../components/MediaRow";
import type { FavouritesState } from "../useFavourites";
import { BUTTON_PRIMARY, ERROR_CLASS, INPUT_CLASS, kindLabel, SECTION_TITLE } from "../ui";

interface PlaylistsViewProps {
  favourites: FavouritesState;
}

interface Notice {
  tone: "ok" | "error";
  text: string;
}

const EMPTY_FILTERS: ChannelFilters = { q: "", kind: "", playlistId: "" };
const SECTION_MODES: readonly SectionMode[] = ["auto", "tv", "radio"];

function parseSectionMode(value: string): SectionMode {
  return SECTION_MODES.find((mode) => mode === value) ?? "auto";
}

function parseKind(value: string): ChannelFilters["kind"] {
  return value === "tv" || value === "radio" ? value : "";
}

function describeImport(result: ImportResult): string {
  const { tvCount, radioCount, name } = result.playlist;
  const noun = result.imported === 1 ? "entry" : "entries";
  const parts = [
    `Imported ${result.imported} ${noun} into "${name}" (${tvCount} TV, ${radioCount} radio).`,
  ];
  if (result.skipped > 0) {
    parts.push(`Skipped ${result.skipped} malformed or duplicate lines.`);
  }
  if (result.truncated) {
    parts.push("The playlist was cut off at the entry limit.");
  }
  return parts.join(" ");
}

async function loadLibrary(
  filters: ChannelFilters,
): Promise<{ channels: ChannelEntry[]; playlists: PlaylistSummary[] }> {
  const [channels, playlists] = await Promise.all([getChannels(filters), getPlaylists()]);
  return { channels, playlists };
}

export function PlaylistsView({ favourites }: PlaylistsViewProps) {
  const [channels, setChannels] = useState<ChannelEntry[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [filters, setFilters] = useState<ChannelFilters>(EMPTY_FILTERS);
  const [sectionMode, setSectionMode] = useState<SectionMode>("auto");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    loadLibrary(EMPTY_FILTERS)
      .then((library) => {
        if (active) {
          setChannels(library.channels);
          setPlaylists(library.playlists);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setNotice({ tone: "error", text: errorMessage(err) });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function applyFilters(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    try {
      setChannels(await getChannels(filters));
      setNotice(null);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    }
  }

  async function runImport(task: () => Promise<ImportResult>): Promise<void> {
    setBusy(true);
    setNotice(null);
    try {
      const result = await task();
      setNotice({ tone: "ok", text: describeImport(result) });
      const library = await loadLibrary(filters);
      setChannels(library.channels);
      setPlaylists(library.playlists);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  function handleUrlImport(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = url.trim();
    if (trimmed === "") {
      setNotice({ tone: "error", text: "Enter a playlist URL." });
      return;
    }
    void runImport(() => importPlaylistUrl(trimmed, sectionMode));
  }

  function handleFileImport(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (file === null) {
      setNotice({ tone: "error", text: "Choose a playlist file first." });
      return;
    }
    void runImport(() => importPlaylistFile(file, sectionMode));
  }

  return (
    <section aria-labelledby="playlists-heading" className="grid gap-8">
      <h2 id="playlists-heading" className={SECTION_TITLE}>
        Playlists and TV
      </h2>

      <div className="grid gap-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
        <label className="flex max-w-xs flex-col gap-1 text-sm text-zinc-300">
          <span>Section for imported entries</span>
          <select
            value={sectionMode}
            onChange={(event) => setSectionMode(parseSectionMode(event.target.value))}
            className={INPUT_CLASS}
          >
            <option value="auto">Detect TV and radio</option>
            <option value="tv">All TV</option>
            <option value="radio">All radio</option>
          </select>
        </label>

        <form onSubmit={handleUrlImport} className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm text-zinc-300">
            <span>Playlist URL</span>
            <input
              type="url"
              value={url}
              maxLength={2048}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/list.m3u"
              className={INPUT_CLASS}
            />
          </label>
          <button type="submit" disabled={busy} className={BUTTON_PRIMARY}>
            Import URL
          </button>
        </form>

        <form onSubmit={handleFileImport} className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm text-zinc-300">
            <span>Playlist file</span>
            <input
              type="file"
              accept=".m3u,.m3u8,.txt,audio/x-mpegurl"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="text-sm text-zinc-300 file:mr-3 file:rounded-xl file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-zinc-100"
            />
          </label>
          <button type="submit" disabled={busy} className={BUTTON_PRIMARY}>
            Import file
          </button>
        </form>

        {notice !== null && (
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            className={
              notice.tone === "error"
                ? ERROR_CLASS
                : "rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-2 text-sm text-emerald-100"
            }
          >
            {notice.text}
          </p>
        )}
      </div>

      <div className="grid gap-4">
        <h3 className="text-base font-semibold text-zinc-100">Channels and stations</h3>
        <form
          onSubmit={(event) => {
            void applyFilters(event);
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm text-zinc-300">
            <span>Search</span>
            <input
              type="search"
              value={filters.q}
              maxLength={100}
              onChange={(event) => setFilters((prev) => ({ ...prev, q: event.target.value }))}
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-zinc-300">
            <span>Type</span>
            <select
              value={filters.kind}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, kind: parseKind(event.target.value) }))
              }
              className={INPUT_CLASS}
            >
              <option value="">All</option>
              <option value="tv">TV</option>
              <option value="radio">Radio</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-zinc-300">
            <span>Playlist</span>
            <select
              value={filters.playlistId}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, playlistId: event.target.value }))
              }
              className={INPUT_CLASS}
            >
              <option value="">All playlists</option>
              {playlists.map((playlist) => (
                <option key={playlist.id} value={String(playlist.id)}>
                  {playlist.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={BUTTON_PRIMARY}>
            Filter
          </button>
        </form>

        <ul className="grid gap-3">
          {channels.map((channel) => (
            <MediaRow
              key={channel.itemKey}
              item={channel}
              meta={`${kindLabel(channel.kind)} · ${channel.groupTitle ?? "No group"} · ${channel.playlistName}`}
              isFavourite={favourites.isFavourite(channel.itemKey)}
              onToggleFavourite={favourites.toggle}
            />
          ))}
        </ul>
        {channels.length === 0 && (
          <p className="text-sm text-zinc-400">
            No channels match. Import a playlist above, or change the filters.
          </p>
        )}
      </div>
    </section>
  );
}

export type { Kind };
