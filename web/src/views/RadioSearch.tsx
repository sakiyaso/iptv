import { useState, type FormEvent } from "react";
import { errorMessage, searchRadio, type MediaItem, type RadioStation } from "../api";
import { MediaRow } from "../components/MediaRow";
import type { FavouritesState } from "../useFavourites";
import { BUTTON_PRIMARY, ERROR_CLASS, INPUT_CLASS, SECTION_TITLE } from "../ui";

interface RadioSearchProps {
  favourites: FavouritesState;
}

type SearchStatus = "idle" | "loading" | "done";

function toMediaItem(station: RadioStation): MediaItem {
  return {
    itemKey: `radio:${station.stationuuid}`,
    kind: "radio",
    title: station.name,
    streamUrl: station.streamUrl,
    logoUrl: station.logoUrl,
  };
}

function describeStation(station: RadioStation): string {
  const parts = [
    station.country,
    station.codec,
    station.bitrate > 0 ? `${station.bitrate} kbps` : "",
  ];
  return parts.filter((part) => part !== "").join(" · ");
}

export function RadioSearch({ favourites }: RadioSearchProps) {
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [tag, setTag] = useState("");
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const params = { name: name.trim(), country: country.trim(), tag: tag.trim() };
    if (params.name === "" && params.country === "" && params.tag === "") {
      setError("Enter a station name, country or tag.");
      return;
    }

    setStatus("loading");
    setError(null);
    try {
      setStations(await searchRadio(params));
      setStatus("done");
    } catch (err) {
      setStations([]);
      setError(errorMessage(err));
      setStatus("idle");
    }
  }

  return (
    <section aria-labelledby="radio-heading" className="grid gap-6">
      <div className="grid gap-2">
        <h2 id="radio-heading" className={SECTION_TITLE}>
          Radio stations
        </h2>
        <p className="text-sm text-zinc-400">
          Searches the community Radio Browser directory. Only stations marked as working are shown.
        </p>
      </div>

      <form
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        className="grid gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      >
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          <span>Station name</span>
          <input
            type="search"
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          <span>Country</span>
          <input
            type="search"
            value={country}
            maxLength={100}
            onChange={(event) => setCountry(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-300">
          <span>Genre or tag</span>
          <input
            type="search"
            value={tag}
            maxLength={100}
            onChange={(event) => setTag(event.target.value)}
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
      {status === "done" && stations.length === 0 && (
        <p className="text-sm text-zinc-400">No working stations matched.</p>
      )}

      <ul className="grid gap-3">
        {stations.map((station) => {
          const item = toMediaItem(station);
          return (
            <MediaRow
              key={item.itemKey}
              item={item}
              meta={describeStation(station)}
              isFavourite={favourites.isFavourite(item.itemKey)}
              onToggleFavourite={favourites.toggle}
            />
          );
        })}
      </ul>
    </section>
  );
}
