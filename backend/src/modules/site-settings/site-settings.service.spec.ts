import { SiteSettingsService, STUDENT_COLORS } from "./site-settings.service";

const serviceWith = (value?: string) =>
  new SiteSettingsService({
    systemSettings: { findUnique: async () => (value === undefined ? null : { value }) },
  } as any);

describe("SiteSettingsService", () => {
  it("uses the logo colour until an admin chooses one", async () => {
    expect(await serviceWith().getAppearance()).toEqual({ colorScheme: "violet" });
  });

  it("returns the chosen colour, and the logo colour for a value it doesn't know", async () => {
    expect(await serviceWith("teal").getAppearance()).toEqual({ colorScheme: "teal" });
    expect(await serviceWith("zinc").getAppearance()).toEqual({ colorScheme: "violet" });
  });

  it("doesn't offer the greys that disappear in dark mode", () => {
    expect(STUDENT_COLORS).not.toContain("slate");
    expect(STUDENT_COLORS).not.toContain("zinc");
  });
});
