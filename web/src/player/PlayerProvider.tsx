import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MediaEngine } from "./media-engine";
import {
  PlayerContext,
  type PlayerActions,
  type PlayerContextValue,
  type PlayerState,
} from "./player-context";
import type { PlayableItem } from "./types";

const INITIAL_STATE: PlayerState = {
  item: null,
  status: "idle",
  errorMessage: null,
  volume: 1,
};

/** Records a play in the local history. Failures are ignored, because history is not critical. */
function recordHistory(item: PlayableItem): void {
  const body = {
    itemKey: item.itemKey,
    kind: item.kind,
    title: item.title,
    streamUrl: item.streamUrl,
    logoUrl: item.logoUrl,
  };
  fetch("/api/history", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

/**
 * Owns one media element for the whole app, so playback continues while the user navigates.
 * Radio plays through the hidden element. A TV item shows the same element as a full video view.
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const mediaRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<MediaEngine | null>(null);
  const currentItemRef = useRef<PlayableItem | null>(null);
  const [state, setState] = useState<PlayerState>(INITIAL_STATE);

  useEffect(() => {
    const media = mediaRef.current;
    if (media === null) {
      return undefined;
    }
    const engine = new MediaEngine(media, {
      onPlaying: () =>
        setState((prev) =>
          prev.item === null ? prev : { ...prev, status: "playing", errorMessage: null },
        ),
      onPaused: () =>
        setState((prev) =>
          prev.status === "playing" || prev.status === "loading"
            ? { ...prev, status: "paused" }
            : prev,
        ),
      onError: (message) =>
        setState((prev) =>
          prev.item === null ? prev : { ...prev, status: "error", errorMessage: message },
        ),
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const actions = useMemo<PlayerActions>(() => {
    const loadItem = (item: PlayableItem): void => {
      setState((prev) => ({ ...prev, item, status: "loading", errorMessage: null }));
      engineRef.current?.load(item.streamUrl);
    };

    return {
      play(item) {
        currentItemRef.current = item;
        loadItem(item);
        recordHistory(item);
      },
      pause() {
        engineRef.current?.pause();
      },
      resume() {
        engineRef.current?.resume();
      },
      retry() {
        const item = currentItemRef.current;
        if (item !== null) {
          loadItem(item);
        }
      },
      stop() {
        currentItemRef.current = null;
        engineRef.current?.stop();
        setState((prev) => ({ ...INITIAL_STATE, volume: prev.volume }));
      },
      setVolume(volume) {
        const clamped = Math.min(1, Math.max(0, volume));
        engineRef.current?.setVolume(clamped);
        setState((prev) => ({ ...prev, volume: clamped }));
      },
    };
  }, []);

  const value = useMemo<PlayerContextValue>(() => ({ state, actions }), [state, actions]);
  const isTv = state.item?.kind === "tv";

  return (
    <PlayerContext.Provider value={value}>
      <div className={isTv ? "fixed inset-0 z-30 flex flex-col bg-black pb-28" : "hidden"}>
        <video
          ref={mediaRef}
          className="min-h-0 w-full flex-1"
          playsInline
          aria-label="Live TV video"
        />
      </div>
      {children}
    </PlayerContext.Provider>
  );
}
