import { describe, expect, it, vi } from "vitest";
import { createMailPacer, isRateLimitRejection, sendWithRateLimitRetry } from "./mail-rate-limit.mjs";

describe("mail delivery pacing", () => {
  it("spaces concurrent attempts using one shared queue", async () => {
    let time = 0;
    const waits = [];
    const pace = createMailPacer({
      intervalMs: 300,
      now: () => time,
      sleep: async (ms) => { waits.push(ms); time += ms; },
    });
    await Promise.all(Array.from({ length: 5 }, () => pace()));
    expect(waits).toEqual([300, 300, 300, 300]);
  });

  it("retries explicit rate rejections with backoff and paces every attempt", async () => {
    const rejection = Object.assign(new Error("Message failed: 550 Too many requests"), { responseCode: 550 });
    const send = vi.fn().mockRejectedValueOnce(rejection).mockRejectedValueOnce(rejection).mockResolvedValue("accepted");
    const waitForTurn = vi.fn();
    const sleep = vi.fn();
    await expect(sendWithRateLimitRetry(send, { waitForTurn, sleep })).resolves.toBe("accepted");
    expect(waitForTurn).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[2000], [4000]]);
  });

  it("does not retry ambiguous failures or unrelated SMTP rejections", async () => {
    for (const error of [new Error("Connection timed out"), new Error("550 Mailbox unavailable")]) {
      const send = vi.fn().mockRejectedValue(error);
      await expect(sendWithRateLimitRetry(send, { waitForTurn: async () => {}, sleep: async () => {} })).rejects.toBe(error);
      expect(send).toHaveBeenCalledTimes(1);
    }
    expect(isRateLimitRejection(new Error("Rate limit while connection timed out"))).toBe(false);
  });

  it("stops after three retries", async () => {
    const error = new Error("550 Too many requests");
    const send = vi.fn().mockRejectedValue(error);
    await expect(sendWithRateLimitRetry(send, { waitForTurn: async () => {}, sleep: async () => {} })).rejects.toBe(error);
    expect(send).toHaveBeenCalledTimes(4);
  });
});
