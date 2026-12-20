import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlayerProvider } from "../player/PlayerProvider";
import { useFavourites } from "../useFavourites";
import { MovieSearch } from "./MovieSearch";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function installFetch() {
  const fetchMock = vi.fn(async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    if (url.startsWith("/api/catalog/search?")) {
      return json({
        items: [
          {
            itemKey: "stream:abc123",
            kind: "tv",
            title: "Night Classic",
            streamUrl: "https://cdn.example.com/night.m3u8",
            logoUrl: null,
            category: "movies",
            country: "US",
            quality: "720p",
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
      <MovieSearch favourites={favourites} />
    </PlayerProvider>
  );
}

describe("MovieSearch", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("searches the movie category and shows the matching streams", async () => {
    const fetchMock = installFetch();
    render(<Harness />);

    fireEvent.change(screen.getByLabelText("Title or channel"), { target: { value: "night" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText("Night Classic")).toBeTruthy();
    const requested = fetchMock.mock.calls.map(([input]) => String(input));
    expect(requested.some((url) => url.includes("q=night"))).toBe(true);
    expect(requested.some((url) => url.includes("category=movies"))).toBe(true);
  });

  it("rejects a country value that is not a two-letter code", () => {
    installFetch();
    render(<Harness />);

    fireEvent.change(screen.getByLabelText("Country code"), { target: { value: "USA" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(screen.getByRole("alert").textContent).toContain("two-letter code");
  });
});
