import { describe, expect, it } from "vitest";
import { renderBlogPost } from "../src/lib/server/render-blog.ts";

describe("blog table of contents", () => {
  it("links rendered headings, handles repeated titles, and ignores code blocks", () => {
    const { bodyHtml, toc } = renderBlogPost(
      "# Overview\n\n## **First** [section](https://example.com)\n\n### Details\n\n## Details\n\n```md\n## Not a heading\n```",
      {},
      false,
    );

    expect(toc).toEqual([
      { id: "post-section-1", depth: 1, text: "Overview" },
      { id: "post-section-2", depth: 2, text: "First section" },
      { id: "post-section-3", depth: 3, text: "Details" },
      { id: "post-section-4", depth: 2, text: "Details" },
    ]);
    for (const heading of toc) {
      expect(bodyHtml).toContain(`id="${heading.id}"`);
    }
    expect(bodyHtml).toContain('<a href="https://example.com">section</a>');
  });

  it("resolves Obsidian heading links, including forward references and aliases", () => {
    const body = "See [[#1 Quote]] and [[#1 Quote|the quote]].\n\n# Other\n\n# 1 Quote\n\n`[[#1 Quote]]`\n\n[[#Missing]]";
    for (const draft of [false, true]) {
      const { bodyHtml } = renderBlogPost(body, {}, draft);
      expect(bodyHtml).toContain('<a href="#post-section-2">1 Quote</a>');
      expect(bodyHtml).toContain('<a href="#post-section-2">the quote</a>');
      expect(bodyHtml).toContain('<code>[[#1 Quote]]</code>');
      expect(bodyHtml).toContain('[[#Missing]]');
    }
  });

  it("preserves draft and published image resolution", () => {
    const images = {
      "/src/content/blog/photo.jpg": "/assets/published.jpg",
      "/src/content/blog/drafts/photo.jpg": "/assets/draft.jpg",
      "/src/content/blog/drafts/Portrait (2019).png": "/assets/portrait.png",
    };
    expect(renderBlogPost("![Photo](./photo.jpg)", images, false).bodyHtml)
      .toContain('src="/assets/published.jpg"');
    expect(renderBlogPost("![Photo](./photo.jpg)", images, true).bodyHtml)
      .toContain('src="/assets/draft.jpg"');
    expect(renderBlogPost("![Portrait](./Portrait%20(2019).png)", images, true).bodyHtml)
      .toContain('src="/assets/portrait.png"');
    expect(renderBlogPost("Just text", images, false).toc).toEqual([]);
  });

  it("supports optional image widths with captions in drafts and published posts", () => {
    const images = {
      "/src/content/blog/photo.png": "/assets/published.png",
      "/src/content/blog/drafts/photo.png": "/assets/draft.png",
    };
    for (const draft of [false, true]) {
      const result = renderBlogPost('![Alt text|300](./photo.png "A caption")', images, draft).bodyHtml;
      expect(result).toContain(`src="/assets/${draft ? "draft" : "published"}.png" alt="Alt text" width="300"`);
      expect(result).toContain("<figcaption>A caption</figcaption>");
    }
    const original = renderBlogPost("![Alt text](./photo.png)", images, false).bodyHtml;
    expect(original).toContain('alt="Alt text"');
    expect(original).not.toContain('width=');
    const invalid = renderBlogPost("![Alt text|0](./photo.png)", images, false).bodyHtml;
    expect(invalid).toContain('alt="Alt text|0"');
  });
});
