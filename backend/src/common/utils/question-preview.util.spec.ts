import { questionPreview } from "./question-preview.util";

describe("questionPreview", () => {
  it("drops formatting, pictures and the question id", () =>
    expect(questionPreview("<p>A man &amp; his <strong>dog</strong> **fell** ![x](y.png) <strong>(Question Id: 502148)</strong></p>")).toBe(
      "A man & his dog fell"
    ));
  it("keeps signs that only look like formatting", () =>
    expect(questionPreview("BP <90 mmHg and pH > 7.2")).toBe("BP <90 mmHg and pH > 7.2"));
  it("ends a long question at a word", () => {
    const text = questionPreview("word ".repeat(60));
    expect(text.endsWith("word…")).toBe(true);
    expect(text.length).toBeLessThanOrEqual(161);
  });
  it("is empty without text", () => expect(questionPreview(null)).toBe(""));
});
