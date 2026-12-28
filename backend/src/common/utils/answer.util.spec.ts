import { checkAnswer } from "./answer.util";

const choices = [
  { text: "Stroke", isCorrect: false, order: 3 },
  { text: "Asthma", isCorrect: false, order: 1 },
  { text: "Gout", isCorrect: true, order: 2 },
];

describe("checkAnswer", () => {
  it("reads a letter as the option's place, whatever order the options arrive in", () => {
    expect(checkAnswer("B", choices)).toBe(true);
    expect(checkAnswer("A", choices)).toBe(false);
  });

  it("reads the option's text", () => {
    expect(checkAnswer("Gout", choices)).toBe(true);
    expect(checkAnswer("Stroke", choices)).toBe(false);
  });

  it("counts an unknown answer as wrong and a missing one as not answered", () => {
    expect(checkAnswer("Z", choices)).toBe(false);
    expect(checkAnswer("something else", choices)).toBe(false);
    expect(checkAnswer(" ", choices)).toBeNull();
    expect(checkAnswer(null, choices)).toBeNull();
  });

  it("prefers the place when an option's text is a letter", () => {
    const bloodGroups = [
      { text: "O", isCorrect: false, order: 1 },
      { text: "A", isCorrect: true, order: 2 },
    ];
    expect(checkAnswer("A", bloodGroups)).toBe(false);
    expect(checkAnswer("B", bloodGroups)).toBe(true);
    expect(checkAnswer("O", bloodGroups)).toBe(false);
  });
});
