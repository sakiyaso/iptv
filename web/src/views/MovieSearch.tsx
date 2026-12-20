import { useState, type FormEvent } from "react";
import { errorMessage, searchCatalog, type CatalogEntry } from "../api";
import { MediaRow } from "../components/MediaRow";
import type { FavouritesState } from "../useFavourites";
import { BUTTON_PRIMARY, ERROR_CLASS, INPUT_CLASS, SECTION_TITLE } from "../ui";

interface MovieSearchProps {
  favourites: FavouritesState;
}

type SearchStatus = "idle" | "loading" | "done";

const DEFAULT_CATEGORY = "movies";
const CATEGORY_PATTERN = /^[A-Za-z0-9-]{1,50}$/;
const COUNTRY_PATTERN = /^[A-Za-z]{2}$/;

function describeEntry(entry: CatalogEntry): string {
  const parts = [entry.country, entry.category, entry.quality ?? ""];
  return parts.filter((part) => part !== "").join(" · ");
}

export function MovieSearch({ favourites }: MovieSearchProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(DEFAULT_CATEGORY);
  const [country, setCountry] = useState("");
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const params = {
      q: title.trim(),
      category: category.trim().toLowerCase(),
      country: country.trim().toUpperCase(),
    };

    if (params.category !== "" && !CATEGORY_PATTERN.test(params.category)) {
      setError("Category may only contain letters, digits and hyphens.");
      return;
    }
    if (params.country !== "" && !COUNTRY_PATTERN.test(params.country)) {
      setError("Country must be a two-letter code, such as US or DE.");
      return;
    }

    setStatus("loading");
    setError(null);
    try {
      setEntries(await searchCatalog(params));
      setStatus("done");
    } catch (err) {
      setEntries([]);
      setError(errorMessage(err));
      setStatus("idle");
    }
  }

  return (
    <section aria-labelledby="movies-heading" className="grid gap-6">
      <div className="grid gap-2">
        <h2 id="movies-heading" className={SECTION_TITLE}>
          Movies and streams
        </h2>
        <p className="text-sm text-zinc-400">
          Searches live streams in the public iptv-org directory. Many streams are dead or
          geo-restricted. Leave the fields empty to list the movie streams.
        </p>
      </div>

      <form
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        className="grid gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      >
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          <span>Title or channel</span>
          <input
            type="search"
            value={title}
            maxLength={100}
            onChange={(event) => setTitle(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          <span>Category</span>
          <input
            type="search"
            value={category}
            maxLength={50}
            placeholder="movies"
            onChange={(event) => setCategory(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          <span>Country code</span>
          <input
            type="search"
            value={country}
            maxLength={2}
            placeholder="US"
            onChange={(event) => setCountry(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <button type="submit" disabled={status === "loading"} className={BUTTON_PRIMARY}>
          Search
        </button>
      </form>

      {error !== null && (
        <p role="alert" className={ERROR_CLASS}>
          {error}
        </p>
      )}
      {status === "loading" && (
        <p role="status" className="text-sm text-zinc-400">
          Searching…
        </p>
      )}
      {status === "done" && entries.length === 0 && (
        <p className="text-sm text-zinc-400">No streams matched.</p>
      )}

      <ul className="grid gap-3">
        {entries.map((entry) => (
          <MediaRow
            key={entry.itemKey}
            item={entry}
            meta={describeEntry(entry)}
            isFavourite={favourites.isFavourite(entry.itemKey)}
            onToggleFavourite={favourites.toggle}
          />
        ))}
      </ul>
    </section>
  );
}
