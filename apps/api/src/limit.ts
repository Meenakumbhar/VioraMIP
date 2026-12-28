/** Counts attempts in Redis (Upstash). True = allowed. */
export type Limit = (key: string, max: number, seconds: number) => Promise<boolean>;

export const upstash =
  (url: string, token: string): Limit =>
  async (key, max, seconds) => {
    try {
      const res = await fetch(`${url}/multi-exec`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify([["INCR", key], ["EXPIRE", key, seconds, "NX"]]),
        signal: AbortSignal.timeout(3_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const [count] = (await res.json()) as [{ result: number }];
      return count.result <= max;
    } catch (e) {
      // Losing the counter must not stop real people
      console.error("Attempt limit unavailable:", e instanceof Error ? e.message : e);
      return true;
    }
  };
