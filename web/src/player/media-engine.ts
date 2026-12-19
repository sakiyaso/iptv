import Hls, { type ErrorData } from "hls.js";

export const LOAD_TIMEOUT_MS = 20_000;

const FAILURE_MESSAGE =
  "This stream could not be played. Check that it is online, then press Retry.";

export interface EngineCallbacks {
  onPlaying: () => void;
  onPaused: () => void;
  onError: (message: string) => void;
}

interface Attempt {
  url: string;
  viaProxy: boolean;
}

export function proxiedStreamUrl(url: string): string {
  return `/api/proxy?url=${encodeURIComponent(url)}`;
}

function isHlsUrl(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith(".m3u8");
  } catch {
    return false;
  }
}

/**
 * Plays one stream at a time on a media element. It tries the stream directly first and
 * retries once through the local stream proxy. A load that does not start within
 * LOAD_TIMEOUT_MS counts as a failure, so the UI never waits forever.
 */
export class MediaEngine {
  private readonly media: HTMLMediaElement;
  private readonly callbacks: EngineCallbacks;
  private attempt: Attempt | null = null;
  private hasSource = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private hls: Hls | null = null;

  private readonly handlePlaying = (): void => {
    this.clearTimer();
    this.callbacks.onPlaying();
  };

  private readonly handlePause = (): void => {
    if (!this.media.ended) {
      this.callbacks.onPaused();
    }
  };

  private readonly handleMediaError = (): void => {
    this.handleFailure();
  };

  constructor(media: HTMLMediaElement, callbacks: EngineCallbacks) {
    this.media = media;
    this.callbacks = callbacks;
    media.addEventListener("playing", this.handlePlaying);
    media.addEventListener("pause", this.handlePause);
    media.addEventListener("error", this.handleMediaError);
  }

  load(url: string): void {
    this.start({ url, viaProxy: false });
  }

  pause(): void {
    this.media.pause();
  }

  resume(): void {
    this.playOrFail();
  }

  setVolume(volume: number): void {
    this.media.volume = Math.min(1, Math.max(0, volume));
  }

  stop(): void {
    this.teardown();
    this.attempt = null;
    if (this.hasSource) {
      this.hasSource = false;
      this.media.removeAttribute("src");
      this.media.load();
    }
  }

  destroy(): void {
    this.stop();
    this.media.removeEventListener("playing", this.handlePlaying);
    this.media.removeEventListener("pause", this.handlePause);
    this.media.removeEventListener("error", this.handleMediaError);
  }

  private start(attempt: Attempt): void {
    this.teardown();
    this.attempt = attempt;
    this.hasSource = true;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.handleFailure();
    }, LOAD_TIMEOUT_MS);

    const source = attempt.viaProxy ? proxiedStreamUrl(attempt.url) : attempt.url;
    if (isHlsUrl(attempt.url)) {
      if (Hls.isSupported()) {
        this.startHls(source);
        return;
      }
      if (this.media.canPlayType("application/vnd.apple.mpegurl") === "") {
        this.fail();
        return;
      }
    }

    this.media.src = source;
    this.playOrFail();
  }

  private startHls(source: string): void {
    const hls = new Hls();
    this.hls = hls;
    hls.on(Hls.Events.ERROR, (_event, data: ErrorData) => {
      if (data.fatal) {
        this.handleFailure();
      }
    });
    hls.attachMedia(this.media);
    hls.loadSource(source);
    this.playOrFail();
  }

  private playOrFail(): void {
    this.media.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        this.callbacks.onPaused();
        return;
      }
      this.handleFailure();
    });
  }

  private handleFailure(): void {
    const attempt = this.attempt;
    if (attempt === null) {
      return;
    }
    if (!attempt.viaProxy) {
      this.start({ url: attempt.url, viaProxy: true });
      return;
    }
    this.fail();
  }

  private fail(): void {
    this.teardown();
    this.attempt = null;
    this.callbacks.onError(FAILURE_MESSAGE);
  }

  private teardown(): void {
    this.clearTimer();
    if (this.hls !== null) {
      this.hls.destroy();
      this.hls = null;
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
