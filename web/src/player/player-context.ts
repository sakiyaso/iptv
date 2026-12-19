import { createContext, useContext } from "react";
import type { PlayableItem } from "./types";

export type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "error";

export interface PlayerState {
  item: PlayableItem | null;
  status: PlayerStatus;
  errorMessage: string | null;
  volume: number;
}

export interface PlayerActions {
  play: (item: PlayableItem) => void;
  pause: () => void;
  resume: () => void;
  retry: () => void;
  stop: () => void;
  setVolume: (volume: number) => void;
}

export interface PlayerContextValue {
  state: PlayerState;
  actions: PlayerActions;
}

export const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer(): PlayerContextValue {
  const value = useContext(PlayerContext);
  if (value === null) {
    throw new Error("usePlayer must be used inside PlayerProvider");
  }
  return value;
}
