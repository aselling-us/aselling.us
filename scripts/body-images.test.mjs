import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { saveBodyImages } from "../src/lib/server/body-images.ts";
import { renderBlogPost } from "../src/lib/server/render-blog.ts";

let directory;
afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

describe("post body image uploads", () => {
  it("saves two uploaded images and renders both references", async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), "post-images-"));
    const form = new FormData();
    form.append("bodyImage", new File(["first"], "First photo.JPG", { type: "image/jpeg" }));
    form.append("bodyImage", new File(["second"], "second.png", { type: "image/png" }));
    await saveBodyImages(form, directory, ["jpg", "png"]);

    expect(await readFile(path.join(directory, "First photo.JPG"), "utf8")).toBe("first");
    expect(await readFile(path.join(directory, "second.png"), "utf8")).toBe("second");
    const { bodyHtml } = renderBlogPost(
      "![First](./First%20photo.JPG)\n\n![Second](./second.png)",
      {
        "/src/content/blog/drafts/First photo.JPG": "/assets/first.JPG",
        "/src/content/blog/drafts/second.png": "/assets/second.png",
      },
      true,
    );
    expect(bodyHtml).toContain('src="/assets/first.JPG"');
    expect(bodyHtml).toContain('src="/assets/second.png"');
  });

  it("preserves existing files and removes partial uploads on collision", async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), "post-images-"));
    await writeFile(path.join(directory, "existing.png"), "original");
    const form = new FormData();
    form.append("bodyImage", new File(["new"], "new.png"));
    form.append("bodyImage", new File(["replacement"], "existing.png"));
    await expect(saveBodyImages(form, directory, ["png"])).rejects.toThrow();
    expect(await readdir(directory)).toEqual(["existing.png"]);
    expect(await readFile(path.join(directory, "existing.png"), "utf8")).toBe("original");
  });
});
