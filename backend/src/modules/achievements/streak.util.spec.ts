import { streakToday } from "./streak.util";

describe("streakToday", () => {
  const now = new Date(2026, 11, 28, 10, 30);
  const active = (day: number) => ({ currentStreak: 4, lastActiveDate: new Date(2026, 11, day) });

  it("keeps the streak today and the day after", () => {
    expect(streakToday(active(28), now)).toBe(4);
    expect(streakToday(active(27), now)).toBe(4);
  });

  it("ends after a whole day without activity", () => {
    expect(streakToday(active(26), now)).toBe(0);
    expect(streakToday({ currentStreak: 0, lastActiveDate: null }, now)).toBe(0);
  });
});
