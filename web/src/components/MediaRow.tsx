import type { MediaItem } from "../api";
import { usePlayer } from "../player/player-context";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "../ui";

interface MediaRowProps {
  item: MediaItem;
  meta?: string | undefined;
  isFavourite: boolean;
  onToggleFavourite: (item: MediaItem) => Promise<void>;
}

export function MediaRow({ item, meta, isFavourite, onToggleFavourite }: MediaRowProps) {
  const { state, actions } = usePlayer();
  const isPlaying = state.item?.itemKey === item.itemKey && state.status === "playing";

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-3">
      {item.logoUrl !== null ? (
        <img
          src={item.logoUrl}
          alt=""
          loading="lazy"
          className="h-10 w-10 shrink-0 rounded-xl bg-zinc-800 object-cover"
        />
      ) : (
        <div aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl bg-zinc-800" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-zinc-100">{item.title}</p>
        {meta !== undefined && meta !== "" && (
          <p className="truncate text-sm text-zinc-400">{meta}</p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Play ${item.title}`}
          onClick={() => actions.play(item)}
          className={BUTTON_PRIMARY}
        >
          {isPlaying ? "Playing" : "Play"}
        </button>
        <button
          type="button"
          aria-pressed={isFavourite}
          aria-label={
            isFavourite ? `Remove ${item.title} from favourites` : `Add ${item.title} to favourites`
          }
          onClick={() => {
            void onToggleFavourite(item);
          }}
          className={BUTTON_SECONDARY}
        >
          Favourite
        </button>
      </div>
    </li>
  );
}
