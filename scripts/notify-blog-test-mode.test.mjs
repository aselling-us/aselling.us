import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";

let directory;
afterEach(() => {
  if (directory) rmSync(directory, { recursive: true, force: true });
});

function run(...args) {
  return spawnSync(process.execPath, ["scripts/notify-blog-subscribers.mjs", ...args], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      MAIL_SUBSCRIBERS: "other@example.com",
      WORKER_URL: "http://127.0.0.1:1",
      SYNC_SECRET: "test",
    },
  });
}

describe("draft test emails", () => {
  it("accepts a draft in dry-run test mode without consulting subscribers", () => {
    directory = mkdtempSync(path.join(os.tmpdir(), "draft-email-"));
    const file = path.join(directory, "draft.md");
    writeFileSync(file, '---\ntitle: "Draft post"\ndraft: true\nnotify: false\n---\n\nDraft body.\n');
    const result = run("--test-to", "me@example.com", "--dry-run", file);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Draft post");
    expect(result.stdout).toContain("Test mode: sending only to");
    expect(result.stdout).toContain("Dry run: would email 1 subscriber(s)");
    expect(result.stderr).not.toContain("Worker");
    expect(result.stdout).not.toContain("manual via MAIL_SUBSCRIBERS");

    const normal = run("--dry-run", file);
    expect(normal.stdout).toContain("No newly published blog posts to email");
  });

  it("rejects missing or multiple test recipients before attempting a send", () => {
    for (const args of [
      ["--test-to"],
      ["--test-to", "one@example.com,two@example.com", "post.md"],
      ["--test-to", "one@example.com", "one.md", "two.md"],
    ]) {
      const result = run(...args);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Usage:");
    }
  });
});

describe("manual recipient selection", () => {
  it("skips the Worker subscriber lookup in manual-only dry runs", () => {
    directory = mkdtempSync(path.join(os.tmpdir(), "manual-email-"));
    const file = path.join(directory, "post.md");
    writeFileSync(file, '---\ntitle: "Published post"\n---\n\nBody.\n');
    const result = run("--manual-only", "--dry-run", file);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Dry run: would email 1 subscriber(s)");
    expect(result.stderr).not.toContain("Worker");
  });
});
