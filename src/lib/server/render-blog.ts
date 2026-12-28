import { highlightExtension } from "#lib/highlight-helper.ts";
import { Marked, type TokenizerAndRendererExtension } from "marked";
import markedFootnote from "marked-footnote";

export interface TocEntry {
  id: string;
  depth: number;
  text: string;
}

export function renderBlogPost(
  body: string,
  images: Record<string, string>,
  draft: boolean,
) {
  const toc: TocEntry[] = [];
  const headingIds = new Map<string, string>();
  const normalizeHeading = (heading: string) => heading.trim().replace(/\s+/g, " ").toLowerCase();
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
  const headingLink: TokenizerAndRendererExtension = {
    name: "headingWikiLink",
    level: "inline",
    start(src) { return src.indexOf("[[#") < 0 ? undefined : src.indexOf("[[#"); },
    tokenizer(src) {
      const match = /^\[\[#([^\]\n]+)\]\]/.exec(src);
      if (match) return { type: "headingWikiLink", raw: match[0], text: match[1] };
    },
    renderer(token) {
      const [target, ...alias] = token.text.split("|");
      const id = headingIds.get(normalizeHeading(target));
      return id ? `<a href="#${id}">${escapeHtml(alias.join("|") || target)}</a>` : escapeHtml(token.raw);
    },
  };
  let renderer: Marked;
  const createRenderer = () => new Marked(markedFootnote(), {
    extensions: [highlightExtension, headingLink],
    gfm: true,
    breaks: true,
    renderer: {
      heading(token) {
        const html = this.parser.parseInline(token.tokens);
        if (token.depth < 1 || token.depth > 3) {
          return `<h${token.depth}>${html}</h${token.depth}>\n`;
        }

        const id = `post-section-${toc.length + 1}`;
        const text = this.parser.parseInline(token.tokens, this.parser.textRenderer);
        toc.push({ id, depth: token.depth, text });
        return `<h${token.depth} id="${id}">${html}</h${token.depth}>\n`;
      },
      image({ href, title, text }) {
        const widthMatch = text.match(/\|([1-9]\d{0,4})\s*$/);
        const alt = widthMatch ? text.slice(0, widthMatch.index).trimEnd() : text;
        const escapeAttribute = (value: string) => value.replace(/[&<>"']/g, (character) => ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character]!);
        let src = href;
        if (!/^(https?:|data:|\/)/i.test(href)) {
          let filename = href.replace(/^\.\//, "");
          try {
            filename = decodeURIComponent(filename);
          } catch {
            // Leave malformed escapes untouched and preserve the original URL.
          }
          src = (draft ? images[`/src/content/blog/drafts/${filename}`] : undefined)
            ?? images[`/src/content/blog/${filename}`]
            ?? href;
        }

        const image = `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}"${widthMatch ? ` width="${widthMatch[1]}"` : ""} />`;
        if (title) {
          return `<figure class="post-figure">
          ${image}
          <figcaption>${renderer.parseInline(title, { async: false })}</figcaption>
        </figure>`;
        }
        return image;
      },
    },
  });

  // First collect headings so links can point forward without relying on section order.
  renderer = createRenderer();
  renderer.parse(body, { async: false });
  for (const heading of toc) {
    const key = normalizeHeading(heading.text);
    if (!headingIds.has(key)) headingIds.set(key, heading.id);
  }
  toc.length = 0;
  renderer = createRenderer();
  const bodyHtml = renderer.parse(body, { async: false });
  return { bodyHtml, toc };
}
