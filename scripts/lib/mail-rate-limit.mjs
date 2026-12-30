const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Share one pacer across workers and posts so concurrency cannot create bursts.
export function createMailPacer({ intervalMs = 300, now = () => performance.now(), sleep = delay } = {}) {
  let lastStart = -Infinity;
  let queue = Promise.resolve();

  return () => {
    const turn = queue.then(async () => {
      const wait = Math.max(0, lastStart + intervalMs - now());
      if (wait) await sleep(wait);
      lastStart = now();
    });
    queue = turn.catch(() => {});
    return turn;
  };
}

export function isRateLimitRejection(error) {
  const response = `${error?.response ?? ""} ${error?.message ?? ""}`;
  const code = Number(error?.responseCode);
  const rejected = (code >= 400 && code < 600) || /\b(?:429|4\d\d|5\d\d)\b/.test(response);
  return rejected && /\b(?:too many requests|rate[ -]?limit(?:ed|ing)?|throttl(?:ed|ing)?)\b/i.test(response);
}

export async function sendWithRateLimitRetry(send, { waitForTurn, sleep = delay, maxRetries = 3, onRetry = () => {} }) {
  for (let attempt = 0; ; attempt++) {
    await waitForTurn();
    try {
      return await send();
    } catch (error) {
      if (attempt >= maxRetries || !isRateLimitRejection(error)) throw error;
      const waitMs = 2000 * 2 ** attempt;
      onRetry({ attempt: attempt + 1, waitMs });
      await sleep(waitMs);
    }
  }
}
