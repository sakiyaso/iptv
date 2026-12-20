# Local IPTV

A personal, local-only app for internet radio and (later) live TV. It runs on
`127.0.0.1` only, has one user, and has no accounts or authentication.

## What it does

- Searches radio stations through the [Radio Browser](https://www.radio-browser.info/) API.
  Only stations that Radio Browser marks as working are shown.
- Imports M3U playlists from a URL or a local file. Entries are sorted into TV and radio sections.
- Searches movie and live stream entries in the public [iptv-org](https://iptv-org.github.io/api)
  catalog by title, category and two-letter country code. The app downloads the catalog once per
  hour. Only open, non-adult streams that need no custom headers are shown.
- Lists channels and stations from imported playlists, with text search and filters.
- Favourites and history, stored in a local SQLite database. History keeps the newest 500 plays.
- A persistent player bar that keeps playing while you navigate. HLS (`.m3u8`) uses hls.js.
- A stream proxy as a fallback when direct playback fails. It blocks private, loopback,
  link-local and metadata addresses, and it rewrites HLS manifests so segments also go through it.

You can import any playlist you have the right to use. For example, the public playlists in
[iptv-org/iptv](https://github.com/iptv-org/iptv) work as an import source. Many of those streams
are dead or geo-restricted, so expect failures. The app does not include or scrape any channels.

## Requirements

- Node.js 22 or newer and npm.
- On Arch Linux: `sudo pacman -S nodejs npm git base-devel`.
  `base-devel` is only needed when `better-sqlite3` has to compile from source.

## Install and run

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. The API listens on `http://127.0.0.1:3001`, and Vite proxies `/api` to it.

To keep the database somewhere else, set `DB_PATH`. The default is `server/data/iptv.sqlite`.

## Scripts

| Command             | What it does                                     |
| ------------------- | ------------------------------------------------ |
| `npm run dev`       | Starts the API and the web app together          |
| `npm run build`     | Builds the API and the web app                   |
| `npm test`          | Runs the Vitest unit, API and component tests    |
| `npm run lint`      | Runs ESLint and Prettier checks                  |
| `npm run typecheck` | Runs TypeScript in strict mode for both packages |
| `npm run check`     | Runs typecheck, lint and test                    |

## Local test stream

`fixtures/sample.m3u` points to a 60 second silent WAV served by the app at
`/api/test-stream/silence.wav`. Use it to try playback without public streams.
It does not test HLS or the proxy fallback.

## Manual test checklist

Run `npm run dev` first and open <http://127.0.0.1:5173>.

1. **Radio search**
   - Open the Radio tab, type `jazz` in "Station name", press Search.
   - Expected: a list of stations, each with a country and codec line, a Play and a Favourite button.
   - Press Search with all fields empty. Expected: "Enter a station name, country or tag."
2. **Play and stop**
   - Press Play on a station.
   - Expected: the bottom bar shows the station name, the status changes to "Playing", and audio is audible.
   - Press Pause, then Play again, then Stop. Expected: "Paused", then "Playing", then "Stopped".
     The bar shows "Nothing playing" after Stop.
3. **Stream error and retry**
   - Create `/tmp/broken.m3u` with these two lines:
     `#EXTM3U` and `#EXTINF:-1 group-title="Radio",Broken` followed by
     `http://127.0.0.1:5173/api/test-stream/missing.wav`.
   - Playlists tab: set "Playlist file" to `/tmp/broken.m3u` and press Import file.
   - In the channel list, press Play on "Broken".
   - Expected: after a few seconds the bar shows "Playback failed", a red box says
     "This stream could not be played…", and a Retry button is visible. The UI never stays on "Loading…".
   - Press Retry. Expected: the same error appears again, and the UI stays responsive.
4. **M3U import from a URL**
   - Playlists tab: enter a playlist URL (for example one from iptv-org/iptv) and press Import URL.
   - Expected: a green notice "Imported N entries into …" with TV and radio counts.
     Entries appear in the channel list. Some streams may fail, which is expected.
5. **M3U import from a file**
   - Playlists tab: choose `fixtures/sample.m3u` and press Import file.
   - Expected: "Imported 1 entry into "sample" (0 TV, 1 radio)." The "Local test tone" item appears.
6. **Favourites**
   - Press Favourite on a station. Expected: the button reports pressed, and the label changes to "Remove … from favourites".
   - Open the Favourites tab. Expected: the station is listed.
   - Press Favourite again, either in that tab or elsewhere. Expected: the item disappears.
7. **History**
   - Play a station, then open the History tab. Expected: the station is listed with a time.
   - Press Clear history. Expected: "Nothing played yet."
8. **Proxy fallback (API check)**
   - A public, non-manifest stream: `curl -i "http://127.0.0.1:3001/api/proxy?url=https%3A%2F%2Fexample.com%2F"`.
     Expected: `HTTP/1.1 200` with the upstream content type.
   - A private address: `curl -i "http://127.0.0.1:3001/api/proxy?url=http%3A%2F%2F169.254.169.254%2F"`.
     Expected: `HTTP/1.1 400` with a message that private addresses are not allowed.
   - A manifest: use a public `.m3u8` URL in place of the example. Expected: the segment and key URIs
     start with `/api/proxy?url=`.
9. **Persistence after restart**
   - Add a favourite and play a station. Stop the dev server with Ctrl+C, then run `npm run dev` again.
   - Expected: the favourite and the history entry are still there.

## Known limits

- Playback fallback through the proxy runs only when direct playback fails. CORS and mixed-content
  cases depend on the browser.
- Live TV playback and category filters are basic. Extras such as EPG, recording and multi-user
  support are not part of version 1.
- Radio Browser needs internet access. Without it, the radio search shows an error.
