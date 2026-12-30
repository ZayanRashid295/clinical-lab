import { normalizePhone, PHONE_PATTERN, scorePercent, visitorStatus } from "./sample-visitor.util";

describe("sample visitor rules", () => {
  it.each(["0300 1234567", "+92 300 123-4567", "(042) 3571234", "03001234567"])("accepts %s", (n) =>
    expect(PHONE_PATTERN.test(n)).toBe(true),
  );
  it.each(["", "12345", "abc1234567", "0300+1234567", "1234567890123456", "+"])("refuses %s", (n) =>
    expect(PHONE_PATTERN.test(n)).toBe(false),
  );

  it("stores one form of a number", () => {
    expect(normalizePhone(" 0300 123-4567 ")).toBe("03001234567");
    expect(normalizePhone("+92 (300) 1234567")).toBe("+923001234567");
    expect(normalizePhone("  ")).toBeNull();
    expect(normalizePhone(undefined)).toBeNull();
  });

  it("says what a visitor did", () => {
    const now = Date.parse("2026-12-31T12:00:00Z");
    const ago = (minutes: number) => new Date(now - minutes * 60_000);
    const lead = { phone: "03001234567", startedAt: null, lastActiveAt: null, finishedAt: null, answeredCount: 0 };
    const status = (over: object) => visitorStatus({ ...lead, ...over }, now);

    expect(status({})).toBe("FORM_ONLY");
    expect(status({ phone: null })).toBe("NOT_RECORDED");
    expect(status({ startedAt: ago(5) })).toBe("IN_PROGRESS");
    expect(status({ startedAt: ago(90), lastActiveAt: ago(3), answeredCount: 4 })).toBe("IN_PROGRESS");
    expect(status({ startedAt: ago(90), lastActiveAt: ago(60), answeredCount: 4 })).toBe("STOPPED");
    expect(status({ startedAt: ago(90) })).toBe("OPENED");
    expect(status({ startedAt: ago(90), finishedAt: ago(1), answeredCount: 4 })).toBe("FINISHED");
  });

  it("has no score without answers", () => {
    expect(scorePercent(0, 0)).toBeNull();
    expect(scorePercent(0, 3)).toBe(0);
    expect(scorePercent(11, 15)).toBe(73);
  });
});
