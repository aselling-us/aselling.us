export interface Post {
  slug: string;
  title: string;
  description: string;
  date: string | Date;
  draft: boolean;
  body: string;
  bodyHtml: string;
  tags?: string[];
  cover?: string;
  coverCaption?: string;
  notify?: boolean;
}

export type PostWithMinutes = Post & { minutes: string };

export interface Place {
  id?: string;
  images?: { path: string; url: string }[];
  slug: string;
  name: string;
  kind: "concert" | "travel" | "lived" | "want-to-go" | "third-place" | "event";
  coords?: [number, number];
  location?: string;
  date: string;
  endDate?: string | null;
  detail?: string;
  body?: string;
}

export const placeColors: Record<Place["kind"], string> = {
  concert: "#58a6ff",
  travel: "#3fb950",
  lived: "#d946ef",
  "want-to-go": "#f97316",
  "third-place": "#eab308",
  event: "#f43f5e",
};
