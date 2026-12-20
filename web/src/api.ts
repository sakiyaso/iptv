export type Kind = "radio" | "tv";
export type SectionMode = "auto" | "tv" | "radio";

export interface MediaItem {
  itemKey: string;
  kind: Kind;
  title: string;
  streamUrl: string;
  logoUrl: string | null;
}

export interface RadioStation {
  stationuuid: string;
  name: string;
  streamUrl: string;
  logoUrl: string | null;
  country: string;
  tags: string[];
  codec: string;
  bitrate: number;
}

export interface RadioSearchParams {
  name: string;
  country: string;
  tag: string;
}

export interface CatalogEntry extends MediaItem {
  category: string;
  country: string;
  quality: string | null;
}

export interface CatalogSearchParams {
  q: string;
  category: string;
  country: string;
}

export interface ChannelEntry extends MediaItem {
  groupTitle: string | null;
  playlistId: number;
  playlistName: string;
}

export interface ChannelFilters {
  q: string;
  kind: "" | Kind;
  playlistId: string;
}

export interface FavouriteEntry extends MediaItem {
  createdAt: string;
}

export interface HistoryEntry extends MediaItem {
  id: number;
  playedAt: string;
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

export interface ImportResult {
  playlist: PlaylistSummary;
  imported: number;
  skipped: number;
  truncated: boolean;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

async function readErrorMessage(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === "string"
    ? body.error
    : `Request failed with HTTP ${response.status}`;
}

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return (await response.json()) as T;
}

async function getJson<T>(path: string): Promise<T> {
  return parseJson<T>(await fetch(path));
}

function jsonInit(method: "POST", body: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

/** Copies only the fields the API accepts, so extra fields on channel rows are not sent. */
function toMediaPayload(item: MediaItem): MediaItem {
  return {
    itemKey: item.itemKey,
    kind: item.kind,
    title: item.title,
    streamUrl: item.streamUrl,
    logoUrl: item.logoUrl,
  };
}

export async function searchRadio(params: RadioSearchParams): Promise<RadioStation[]> {
  const query = new URLSearchParams();
  if (params.name !== "") {
    query.set("name", params.name);
  }
  if (params.country !== "") {
    query.set("country", params.country);
  }
  if (params.tag !== "") {
    query.set("tag", params.tag);
  }
  const body = await getJson<{ items: RadioStation[] }>(`/api/radio/search?${query.toString()}`);
  return body.items;
}

export async function searchCatalog(params: CatalogSearchParams): Promise<CatalogEntry[]> {
  const query = new URLSearchParams();
  if (params.q !== "") {
    query.set("q", params.q);
  }
  if (params.category !== "") {
    query.set("category", params.category);
  }
  if (params.country !== "") {
    query.set("country", params.country);
  }
  const body = await getJson<{ items: CatalogEntry[] }>(`/api/catalog/search?${query.toString()}`);
  return body.items;
}

export async function getChannels(filters: ChannelFilters): Promise<ChannelEntry[]> {
  const query = new URLSearchParams();
  if (filters.q !== "") {
    query.set("q", filters.q);
  }
  if (filters.kind !== "") {
    query.set("kind", filters.kind);
  }
  if (filters.playlistId !== "") {
    query.set("playlistId", filters.playlistId);
  }
  const body = await getJson<{ items: ChannelEntry[] }>(`/api/channels?${query.toString()}`);
  return body.items;
}

export async function getFavourites(): Promise<FavouriteEntry[]> {
  const body = await getJson<{ items: FavouriteEntry[] }>("/api/favourites");
  return body.items;
}

export async function toggleFavourite(item: MediaItem): Promise<boolean> {
  const response = await fetch("/api/favourites/toggle", jsonInit("POST", toMediaPayload(item)));
  const body = await parseJson<{ favourite: boolean }>(response);
  return body.favourite;
}

export async function getHistory(): Promise<HistoryEntry[]> {
  const body = await getJson<{ items: HistoryEntry[] }>("/api/history");
  return body.items;
}

export async function clearHistory(): Promise<void> {
  const response = await fetch("/api/history", { method: "DELETE" });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
}

export async function getPlaylists(): Promise<PlaylistSummary[]> {
  const body = await getJson<{ items: PlaylistSummary[] }>("/api/playlists");
  return body.items;
}

export async function importPlaylistUrl(
  url: string,
  sectionMode: SectionMode,
): Promise<ImportResult> {
  const response = await fetch("/api/playlists/import-url", jsonInit("POST", { url, sectionMode }));
  return parseJson<ImportResult>(response);
}

export async function importPlaylistFile(
  file: File,
  sectionMode: SectionMode,
): Promise<ImportResult> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`/api/playlists/import-file?sectionMode=${sectionMode}`, {
    method: "POST",
    body: form,
  });
  return parseJson<ImportResult>(response);
}
