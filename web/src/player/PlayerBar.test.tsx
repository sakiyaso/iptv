import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerBar } from "./PlayerBar";
import { PlayerProvider } from "./PlayerProvider";
import { usePlayer } from "./player-context";
import type { PlayableItem } from "./types";

const loads = vi.hoisted((): string[] => []);

// The engine is replaced by a fake that fails every load, so the error state can be tested.
vi.mock("./media-engine", () => ({
  MediaEngine: class {
    private readonly callbacks: { onError: (message: string) => void };

    constructor(_media: HTMLMediaElement, callbacks: { onError: (message: string) => void }) {
      this.callbacks = callbacks;
    }

    load(url: string): void {
      loads.push(url);
      this.callbacks.onError(
        "This stream could not be played. Check that it is online, then press Retry.",
      );
    }

    pause = (): void => undefined;
    resume = (): void => undefined;
    stop = (): void => undefined;
    setVolume = (): void => undefined;
    destroy = (): void => undefined;
  },
}));

const station: PlayableItem = {
  itemKey: "radio:jazz-fm",
  kind: "radio",
  title: "Jazz FM",
  streamUrl: "https://example.com/jazz.mp3",
  logoUrl: null,
};

function PlayButton() {
  const { actions } = usePlayer();
  return (
    <button type="button" onClick={() => actions.play(station)}>
      Play Jazz
    </button>
  );
}

describe("PlayerBar error state", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    loads.length = 0;
    fetchMock = vi.fn(async () => new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows a readable error with a retry button and retries the stream", () => {
    render(
      <PlayerProvider>
        <PlayButton />
        <PlayerBar />
      </PlayerProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Play Jazz" }));

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("could not be played");
    expect(screen.getByText("Playback failed")).toBeTruthy();
    expect(loads).toEqual(["https://example.com/jazz.mp3"]);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(loads).toHaveLength(2);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("records a play once in history, not again on retry", () => {
    render(
      <PlayerProvider>
        <PlayButton />
        <PlayerBar />
      </PlayerProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Play Jazz" }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/history");
  });
});
