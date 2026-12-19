import type { Kind } from "./api";

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950";

const BUTTON_BASE = `rounded-xl px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

export const BUTTON_PRIMARY = `${BUTTON_BASE} bg-sky-500 text-zinc-950 hover:bg-sky-400`;
export const BUTTON_SECONDARY = `${BUTTON_BASE} bg-zinc-800 text-zinc-100 hover:bg-zinc-700`;

export const INPUT_CLASS =
  "rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors hover:border-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400";

export const SECTION_TITLE = "text-lg font-semibold text-zinc-100";

export const ERROR_CLASS =
  "rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2 text-sm text-red-100";

export function kindLabel(kind: Kind): string {
  return kind === "radio" ? "Radio" : "TV";
}
