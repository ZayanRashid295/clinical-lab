import { daysSinceActive, streakToday, studyDay, studyDayStart } from "./streak.util";

describe("streakToday", () => {
  const now = new Date("2026-12-28T05:30:00Z");
  const active = (day: number) => ({
    currentStreak: 4,
    lastActiveDate: new Date(Date.UTC(2026, 11, day)),
  });

  it("keeps the streak today and the day after", () => {
    expect(streakToday(active(28), now)).toBe(4);
    expect(streakToday(active(27), now)).toBe(4);
  });

  it("ends after a whole day without activity", () => {
    expect(streakToday(active(26), now)).toBe(0);
    expect(streakToday({ currentStreak: 0, lastActiveDate: null }, now)).toBe(0);
  });
});

describe("study day", () => {
  it("changes at midnight in Pakistan", () => {
    const before = new Date("2026-12-27T18:59:59Z"); // 11:59 pm
    const after = new Date("2026-12-27T19:00:00Z"); // midnight
    expect(studyDay(before).toISOString()).toBe("2026-12-27T00:00:00.000Z");
    expect(studyDay(after).toISOString()).toBe("2026-12-28T00:00:00.000Z");
    expect(studyDayStart(after)).toEqual(after);
    expect(daysSinceActive(studyDay(before), before)).toBe(0);
    expect(daysSinceActive(studyDay(before), after)).toBe(1);
  });
});
