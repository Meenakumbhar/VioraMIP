import { expect, it } from "vitest";
import { dayDiff } from "../src/lib/format.ts";
import { deliveryPerformance } from "@viora/studio";

const now = Date.parse("2027-01-15T12:00:00Z");
const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
const d = (delivered: number, took: number, due: number, revisions: number) => ({ deliveredAt: ago(delivered), startedAt: ago(delivered + took), dueAt: ago(due), revisions });

it("splits deliveries into this window, the one before, and weekly on-time/late counts", () => {
  const p = deliveryPerformance([d(1, 2, 0, 1), d(2, 4, 3, 3), d(100, 5, 99, 2), d(200, 1, 199, 0)], now);
  expect(p.weeks).toHaveLength(12);
  expect(p.weeks[11]).toMatchObject({ onTime: 1, late: 1 });
  expect(p.weeks.slice(0, 11).every((w) => w.onTime + w.late === 0)).toBe(true);
  expect(p.current).toEqual({ delivered: 2, onTimeRate: 0.5, turnaroundDays: 3, revisionRounds: 2 });
  expect(p.previous?.delivered).toBe(1);
  expect(deliveryPerformance([], now).current).toBeNull();
});

it("counts calendar days in the reader's time zone", () => {
  const from = Date.parse("2027-01-15T20:00:00Z"); // already the 16th in India
  expect(dayDiff("2027-01-16T10:00:00Z", "Europe/London", from)).toBe(1);
  expect(dayDiff("2027-01-16T10:00:00Z", "Asia/Kolkata", from)).toBe(0);
  expect(dayDiff("2027-01-14T10:00:00Z", "Europe/London", from)).toBe(-1);
});
