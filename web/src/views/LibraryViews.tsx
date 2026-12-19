import { useEffect, useState } from "react";
import {
  clearHistory,
  errorMessage,
  getFavourites,
  getHistory,
  type FavouriteEntry,
  type HistoryEntry,
} from "../api";
import { MediaRow } from "../components/MediaRow";
import type { FavouritesState } from "../useFavourites";
import { BUTTON_SECONDARY, ERROR_CLASS, kindLabel, SECTION_TITLE } from "../ui";

interface LibraryViewProps {
  favourites: FavouritesState;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/** Lists favourites. Removing a favourite here hides it at once, because the view filters on the shared state. */
export function FavouritesView({ favourites }: LibraryViewProps) {
  const [items, setItems] = useState<FavouriteEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getFavourites()
      .then((list) => {
        if (active) {
          setItems(list);
          setLoaded(true);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(errorMessage(err));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const visible = items.filter((item) => favourites.isFavourite(item.itemKey));

  return (
    <section aria-labelledby="favourites-heading" className="grid gap-4">
      <h2 id="favourites-heading" className={SECTION_TITLE}>
        Favourites
      </h2>
      {error !== null && (
        <p role="alert" className={ERROR_CLASS}>
          {error}
        </p>
      )}
      {loaded && visible.length === 0 && (
        <p className="text-sm text-zinc-400">
          No favourites yet. Use the Favourite button on any station or channel.
        </p>
      )}
      <ul className="grid gap-3">
        {visible.map((item) => (
          <MediaRow
            key={item.itemKey}
            item={item}
            meta={kindLabel(item.kind)}
            isFavourite
            onToggleFavourite={favourites.toggle}
          />
        ))}
      </ul>
    </section>
  );
}

export function HistoryView({ favourites }: LibraryViewProps) {
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getHistory()
      .then((list) => {
        if (active) {
          setItems(list);
          setLoaded(true);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(errorMessage(err));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleClear(): Promise<void> {
    try {
      await clearHistory();
      setItems([]);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <section aria-labelledby="history-heading" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="history-heading" className={SECTION_TITLE}>
          History
        </h2>
        <button
          type="button"
          disabled={items.length === 0}
          onClick={() => {
            void handleClear();
          }}
          className={BUTTON_SECONDARY}
        >
          Clear history
        </button>
      </div>
      {error !== null && (
        <p role="alert" className={ERROR_CLASS}>
          {error}
        </p>
      )}
      {loaded && items.length === 0 && <p className="text-sm text-zinc-400">Nothing played yet.</p>}
      <ul className="grid gap-3">
        {items.map((item) => (
          <MediaRow
            key={item.id}
            item={item}
            meta={`${kindLabel(item.kind)} · ${formatTime(item.playedAt)}`}
            isFavourite={favourites.isFavourite(item.itemKey)}
            onToggleFavourite={favourites.toggle}
          />
        ))}
      </ul>
    </section>
  );
}
