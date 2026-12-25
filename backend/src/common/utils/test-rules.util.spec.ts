import { pickRandom } from "./pick-random.util";
import { endsOnlyWhenFinished, isPastDeadline, testDeadline } from "./test-rules.util";

describe("test rules", () => {
  const createdAt = new Date("2026-01-01T10:00:00Z");

  it("gives a deadline only to timed kinds with a limit", () => {
    for (const type of ["timed", "exam", "mock"]) {
      expect(testDeadline({ type, timeLimit: 30, createdAt })).toEqual(new Date("2026-01-01T10:30:00Z"));
      expect(testDeadline({ type, timeLimit: null, createdAt })).toBeNull();
    }
    expect(testDeadline({ type: "practice", timeLimit: 30, createdAt })).toBeNull();
  });

  it("allows a minute for late answers", () => {
    expect(isPastDeadline(new Date(Date.now() - 30_000))).toBe(false);
    expect(isPastDeadline(new Date(Date.now() - 90_000))).toBe(true);
    expect(isPastDeadline(null)).toBe(false);
  });

  it("keeps exams open until they are finished", () => {
    expect(["practice", "timed", "exam", "mock"].map(endsOnlyWhenFinished)).toEqual([false, false, true, true]);
  });
});

describe("pickRandom", () => {
  const items = Array.from({ length: 20 }, (_, i) => i);

  it("returns different items without changing the source", () => {
    const picked = pickRandom(items, 8);
    expect(new Set(picked).size).toBe(8);
    expect(items).toEqual(Array.from({ length: 20 }, (_, i) => i));
    expect(pickRandom(items, 50)).toHaveLength(20);
  });

  it("reaches every item", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) pickRandom(items, 5).forEach((n) => seen.add(n));
    expect(seen.size).toBe(20);
  });
});
