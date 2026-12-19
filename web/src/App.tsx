import { PlayerBar } from "./player/PlayerBar";
import { PlayerProvider } from "./player/PlayerProvider";

export function App() {
  return (
    <PlayerProvider>
      <main className="min-h-screen bg-zinc-950 p-6 pb-32 text-zinc-100">
        <h1 className="text-2xl font-semibold">Local IPTV</h1>
      </main>
      <PlayerBar />
    </PlayerProvider>
  );
}
