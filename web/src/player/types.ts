export interface PlayableItem {
  itemKey: string;
  kind: "radio" | "tv";
  title: string;
  streamUrl: string;
  logoUrl: string | null;
}
