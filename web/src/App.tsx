import { useState } from "react";
import { PlayerBar } from "./player/PlayerBar";
import { PlayerProvider } from "./player/PlayerProvider";
import { FavouritesView, HistoryView } from "./views/LibraryViews";
import { MovieSearch } from "./views/MovieSearch";
import { PlaylistsView } from "./views/PlaylistsView";
import { RadioSearch } from "./views/RadioSearch";
import { useFavourites } from "./useFavourites";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, ERROR_CLASS } from "./ui";

type View = "radio" | "movies" | "playlists" | "favourites" | "history";

const VIEWS: readonly { id: View; label: string }[] = [
  { id: "radio", label: "Radio" },
  { id: "movies", label: "Movies & streams" },
  { id: "playlists", label: "Playlists & TV" },
  { id: "favourites", label: "Favourites" },
  { id: "history", label: "History" },
];

export function App() {
  const [view, setView] = useState<View>("radio");
  const favourites = useFavourites();

  return (
    <PlayerProvider>
      <div className="min-h-screen bg-zinc-950 text-zinc-100">
        <header className="border-b border-zinc-800 px-6 py-4">
          <h1 className="text-2xl font-semibold">Local IPTV</h1>
          <nav aria-label="Sections" className="mt-4 flex flex-wrap gap-2">
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={view === item.id ? "page" : undefined}
                onClick={() => setView(item.id)}
                className={view === item.id ? BUTTON_PRIMARY : BUTTON_SECONDARY}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </header>

        <main className="mx-auto max-w-5xl px-6 py-6 pb-40">
          {favourites.error !== null && (
            <p role="alert" className={`${ERROR_CLASS} mb-4`}>
              {favourites.error}
            </p>
          )}
          {view === "radio" && <RadioSearch favourites={favourites} />}
          {view === "movies" && <MovieSearch favourites={favourites} />}
          {view === "playlists" && <PlaylistsView favourites={favourites} />}
          {view === "favourites" && <FavouritesView favourites={favourites} />}
          {view === "history" && <HistoryView favourites={favourites} />}
        </main>
      </div>
      <PlayerBar />
    </PlayerProvider>
  );
}
