import { questionIdInText, removeQuestionId, withoutQuestionIdInText } from "./question-id-text.util";

describe("removeQuestionId", () => {
  it.each([
    ["What is it? (Question Id: 514019)", "What is it?"],
    ["**What is it?** **(Question Id: 514019)**", "**What is it?**"],
    ["**What is it? (Question Id: 514019)**", "**What is it?**"],
    ["**Question (ID: 514019):**\nWhat is it?", "What is it?"],
    ["<p>What is it? (Question Id: 514019)</p>", "<p>What is it?</p>"],
    [
      "<p><strong>What is it?</strong><strong>  (Question Id: 514</strong><strong>01</strong><strong>9)</strong></p>",
      "<p><strong>What is it?</strong></p>",
    ],
    [
      "<p><strong>What is it? (Question Id: 514</strong><strong>019)</strong></p>",
      "<p><strong>What is it?</strong></p>",
    ],
    ["<p>What is it? (<strong>Question Id: 514019)</strong></p>", "<p>What is it?</p>"],
    ["<p>What is it?</p><p><strong>Question Id: 514019</strong><strong>)</strong></p>", "<p>What is it?</p>"],
  ])("cleans %s", (text, expected) => expect(removeQuestionId(text)).toBe(expected));

  it.each([
    "Which question identifies depression best?",
    "Sodium 128 mmol/L (normal 135-145). <strong>Next</strong> step? ",
    "<p>Text </p><p></p>",
  ])("leaves %s alone", (text) => expect(removeQuestionId(text)).toBe(text));
});

describe("withoutQuestionIdInText", () => {
  it("reads an id split over bold parts", () =>
    expect(questionIdInText("<strong>(Question Id: 514</strong><strong>019)</strong>")).toBe("514019"));

  it("moves the id to the tags when it is not there yet", () => {
    const saved = withoutQuestionIdInText({
      question: "What is it?",
      tags: ["x"],
      questionStemBlocks: [{ type: "TEXT", data: { html: "<p>What is it? (Question Id: 7)</p>", count: 1 } }],
    });
    expect(saved.tags).toEqual(["x", "__questionId:7"]);
    expect(saved.questionStemBlocks).toEqual([{ type: "TEXT", data: { html: "<p>What is it?</p>", count: 1 } }]);
  });

  it("keeps an id that is already in the tags", () => {
    const saved = withoutQuestionIdInText({ question: "A (Question Id: 7)", tags: ["__questionId:7"] });
    expect(saved).toEqual({ question: "A", tags: ["__questionId:7"] });
  });
});
