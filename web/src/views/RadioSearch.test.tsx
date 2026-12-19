import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlayerProvider } from "../player/PlayerProvider";
import { useFavourites } from "../useFavourites";
import { RadioSearch } from "./RadioSearch";

const station = {
  stationuuid: "u1",
  name: "Jazz FM",
  url_resolved: "https://example.com/jazz.mp3",
  url: "https://example.com/jazz.pls",
  favicon: "",
  country: "Netherlands",
  tags: "jazz",
  codec: "MP3",
  bitrate: 128,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function installFetch() {
  const fetchMock = vi.fn(async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    if (url.startsWith("/api/radio/search?")) {
      return json({
        items: [
          {
            stationuuid: station.stationuuid,
            name: station.name,
            streamUrl: "https://example.com/jazz.mp3",
            logoUrl: null,
            country: station.country,
            tags: ["jazz"],
            codec: station.codec,
            bitrate: station.bitrate,
          },
        ],
      });
    }
    if (url === "/api/favourites") {
      return json({ items: [] });
    }
    if (url === "/api/favourites/toggle") {
      return json({ favourite: true });
    }
    return json({ error: "unexpected request" }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function Harness() {
  const favourites = useFavourites();
  return (
    <PlayerProvider>
      <RadioSearch favourites={favourites} />
    </PlayerProvider>
  );
}

describe("RadioSearch", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("searches stations and toggles a favourite", async () => {
    const fetchMock = installFetch();
    render(<Harness />);

    fireEvent.change(screen.getByLabelText("Station name"), { target: { value: "jazz" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText("Jazz FM")).toBeTruthy();
    const requested = fetchMock.mock.calls.map(([input]) => String(input));
    expect(requested.some((url) => url.includes("name=jazz"))).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Add Jazz FM to favourites" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Remove Jazz FM from favourites" })).toBeTruthy(),
    );
    const toggled = fetchMock.mock.calls.map(([input]) => String(input));
    expect(toggled).toContain("/api/favourites/toggle");
  });

  it("asks for a filter before searching", () => {
    installFetch();
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(screen.getByRole("alert").textContent).toContain("Enter a station name");
  });
});
