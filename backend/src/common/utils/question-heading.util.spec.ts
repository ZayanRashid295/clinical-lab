import { removeQuestionHeading } from "./question-heading.util";

describe("removeQuestionHeading", () => {
  it.each([
    ["Interpretation of D-dimer in COVID-19 MUST-KNOW  |  HIGH-YIELD Q 21: A man is ill?", "A man is ill?"],
    ["Vaccination During PregnancyMUST-KNOW | HIGH-YIELDQ 27: A woman asks?", "A woman asks?"],
    ["Title\nMUST-KNOW | HIGH-YIELD\nQ 21: A man\nis ill?", "A man\nis ill?"],
    [
      "<p>Title</p><p><strong>MUST-</strong><strong>KNOW  |</strong><strong>  HIGH-YIELD</strong></p><p><strong>Q 24:</strong> A man.</p><p>More</p>",
      "<p>A man.</p><p>More</p>",
    ],
    ["<p>Title</p><p><strong>MUST-KNOW | HIGH-YIELD</strong></p><p>Q 22: A <b>man</b>.</p>", "<p>A <b>man</b>.</p>"],
    ["<p>T</p><p>MUST-KNOW | HIGH-YIELD</p><p><strong>Q 22: A man.</strong></p>", "<p><strong>A man.</strong></p>"],
  ])("takes the heading off %#", (before, after) => {
    expect(removeQuestionHeading(before)).toBe(after);
    expect(removeQuestionHeading(after)).toBe(after);
  });

  it.each(["A man is ill?", "<p>Q 5: A man.</p>", "What must-know | high-yield?", ""])("leaves %p", (text) => {
    expect(removeQuestionHeading(text)).toBe(text);
  });
});
