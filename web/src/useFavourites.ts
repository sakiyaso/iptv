import { useCallback, useEffect, useState } from "react";
import { errorMessage, getFavourites, toggleFavourite, type MediaItem } from "./api";

export interface FavouritesState {
  isFavourite: (itemKey: string) => boolean;
  toggle: (item: MediaItem) => Promise<void>;
  error: string | null;
}

/** Keeps the set of favourite keys in sync with the API so every view shows the same state. */
export function useFavourites(): FavouritesState {
  const [keys, setKeys] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getFavourites()
      .then((items) => {
        if (active) {
          setKeys(new Set(items.map((item) => item.itemKey)));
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

  const toggle = useCallback(async (item: MediaItem): Promise<void> => {
    try {
      const favourite = await toggleFavourite(item);
      setError(null);
      setKeys((prev) => {
        const next = new Set(prev);
        if (favourite) {
          next.add(item.itemKey);
        } else {
          next.delete(item.itemKey);
        }
        return next;
      });
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  const isFavourite = useCallback((itemKey: string): boolean => keys.has(itemKey), [keys]);

  return { isFavourite, toggle, error };
}
