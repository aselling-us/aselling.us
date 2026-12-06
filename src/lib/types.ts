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
