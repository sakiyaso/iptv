import { usePlayer } from "./player-context";

const STATUS_LABELS = {
  idle: "Stopped",
  loading: "Loading…",
  playing: "Playing",
  paused: "Paused",
  error: "Playback failed",
} as const;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900";

const BUTTON_BASE = `rounded-xl px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

export function PlayerBar() {
  const { state, actions } = usePlayer();
  const { item, status, errorMessage, volume } = state;
  const hasItem = item !== null;

  const handlePrimary = (): void => {
    if (status === "playing") {
      actions.pause();
    } else if (status === "paused") {
      actions.resume();
    } else if (status === "error") {
      actions.retry();
    }
  };

  return (
    <section
      aria-label="Player"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800 bg-zinc-900/95 text-zinc-100 backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
          {item?.logoUrl ? (
            <img
              src={item.logoUrl}
              alt=""
              className="h-12 w-12 shrink-0 rounded-xl bg-zinc-800 object-cover"
            />
          ) : (
            <div aria-hidden="true" className="h-12 w-12 shrink-0 rounded-xl bg-zinc-800" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{item?.title ?? "Nothing playing"}</p>
            <p className="text-xs text-zinc-400" aria-live="polite">
              {STATUS_LABELS[status]}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrimary}
            disabled={!hasItem || status === "loading"}
            className={`${BUTTON_BASE} bg-sky-500 text-zinc-950 hover:bg-sky-400`}
          >
            {status === "playing" ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            onClick={() => actions.stop()}
            disabled={!hasItem}
            className={`${BUTTON_BASE} bg-zinc-800 text-zinc-100 hover:bg-zinc-700`}
          >
            Stop
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(event) => actions.setVolume(Number(event.target.value))}
            className={`w-28 accent-sky-400 ${FOCUS_RING} rounded-xl`}
          />
        </label>

        {status === "error" && errorMessage !== null && (
          <div
            role="alert"
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2 text-sm text-red-100"
          >
            <p>{errorMessage}</p>
            <button
              type="button"
              onClick={() => actions.retry()}
              className={`${BUTTON_BASE} bg-red-300 text-zinc-950 hover:bg-red-200`}
            >
              Retry
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
