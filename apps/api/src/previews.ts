/** Asks the picture maker (apps/previews, on Google Cloud Run) to draw a proof's pages. */
export interface Order {
  source: string;
  pages: { full: string; thumb: string }[];
}
/** The size of each page, or what is wrong with the file. Throws when it's worth trying again. */
export type Draw = (order: Order) => Promise<{ sizes: [number, number][] } | { bad: string }>;

export const cloudRun =
  (url: string, secret: string): Draw =>
  async (order) => {
    const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${secret}` }, body: JSON.stringify(order), signal: AbortSignal.timeout(15 * 60_000) });
    if (!res.ok) throw new Error(`The picture maker answered ${res.status}`);
    const answer = (await res.json()) as { sizes?: [number, number][]; bad?: string };
    if (answer.bad) return { bad: answer.bad };
    if (!answer.sizes?.length) throw new Error("The picture maker failed. Its own log says why");
    return { sizes: answer.sizes };
  };
