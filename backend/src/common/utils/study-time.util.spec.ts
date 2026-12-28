import { plausibleSeconds } from "./study-time.util";

describe("plausibleSeconds", () => {
  const created = new Date("2026-12-28T10:00:00Z");
  const now = new Date("2026-12-28T10:05:00Z");

  it("keeps a possible time", () => {
    expect(plausibleSeconds(90, created, now)).toBe(90);
  });

  it("never exceeds the time since the test was created", () => {
    expect(plausibleSeconds(999999, created, now)).toBe(300);
  });

  it("ignores values that are not a time", () => {
    for (const bad of [-5, "abc", NaN, Infinity, {}]) {
      expect(plausibleSeconds(bad, created, now)).toBe(0);
    }
  });
});
