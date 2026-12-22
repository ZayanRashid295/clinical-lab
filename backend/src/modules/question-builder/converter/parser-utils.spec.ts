import {
  findFirstKeyConceptIndex,
  findPrimaryKeyConceptIndex,
  findQuestionStemIndex,
  findQuestionStemStarts,
  isClassicTriadHeadingLine,
  isKeyConceptHeading,
  isProseParagraph,
  isSystemInvolvedHeading,
  matchQuestionStem,
  parseOptionLine,
  splitStemAndOptionTexts,
} from "./parser-utils";

describe("parser-utils", () => {
  describe("question number line", () => {
    it.each([
      "Q 07: A 35-year-old patient",
      "Q 07 A 35-year-old patient",
      "Q07. A 35-year-old patient",
      "Q 07) A 35-year-old patient",
      "Q 07 – A 35-year-old patient",
    ])("reads %s", (line) => {
      const match = matchQuestionStem(line);
      expect(match?.[1]).toBe("07");
      expect(match?.[2]).toBe("A 35-year-old patient");
    });

    it.each(["Q fever is caused by Coxiella", "Q12 hourly dosing", "Q8h dosing", "Question Id: 512021"])(
      "does not read %s as a question",
      (line) => expect(matchQuestionStem(line)).toBeNull(),
    );

    it("ignores lines without a colon when another line has one", () => {
      const lines = ["Q 12 Hours apart", "Q 01: A patient", "Q 02: Another"];
      expect(findQuestionStemStarts(lines)).toEqual([1, 2]);
      expect(findQuestionStemIndex(["Title", "Q 07 A patient"])).toBe(1);
      expect(findQuestionStemIndex(["Title"])).toBe(-1);
    });
  });

  describe("isSystemInvolvedHeading", () => {
    it("matches System involved lines in answer explanations", () => {
      expect(isSystemInvolvedHeading("System involved: Oral cavity")).toBe(true);
      expect(isSystemInvolvedHeading("System Involved: Respiratory System")).toBe(true);
      expect(isSystemInvolvedHeading("System involved")).toBe(true);
    });

    it("rejects question-level System metadata lines", () => {
      expect(isSystemInvolvedHeading("System: Hematology")).toBe(false);
    });
  });

  describe("isKeyConceptHeading", () => {
    it("matches standalone Key Concept heading", () => {
      expect(isKeyConceptHeading("Key Concept")).toBe(true);
      expect(isKeyConceptHeading("Key Concept — Summary")).toBe(true);
      expect(isKeyConceptHeading("Key Concept of MCQ")).toBe(true);
      expect(isKeyConceptHeading("Key Concept of the MCQ")).toBe(true);
    });

    it("rejects inline key concept lines inside explanations", () => {
      expect(isKeyConceptHeading("Key concept: The anemia is due to inability")).toBe(false);
    });
  });

  describe("isProseParagraph", () => {
    it("treats parenthetical subtitle lines as headings", () => {
      expect(isProseParagraph("(Microcytic Hypochromic Anemia)")).toBe(false);
      expect(isProseParagraph("(Scrapable White Lesions in Diabetic Patient)")).toBe(false);
    });

    it("detects explanatory prose between tables", () => {
      expect(
        isProseParagraph(
          "Severe acute asthma is defined by marked tachypnea (>30/min), inability to speak full sentences.",
        ),
      ).toBe(true);
    });

    it("allows long table headings", () => {
      expect(
        isProseParagraph(
          "Evaluation of Thunderclap Headache in an Anticoagulated Patient – Emergency Assessment for Suspected Subarachnoid Hemorrhage",
        ),
      ).toBe(false);
    });
  });

  describe("parseOptionLine", () => {
    it("parses (Option A) format", () => {
      expect(parseOptionLine("(Option A) Iron deficiency anemia:")).toEqual({
        letter: "A",
        title: "Iron deficiency anemia",
      });
    });

    it("parses A) format", () => {
      expect(parseOptionLine("A) Iron deficiency anemia")).toEqual({
        letter: "A",
        title: "Iron deficiency anemia",
      });
    });
  });

  describe("splitStemAndOptionTexts", () => {
    it("keeps last five lines as options when stem spans multiple paragraphs", () => {
      const paragraphs = [
        "Question Id: 1",
        "Q 01: Start stem",
        "Hemoglobin: 8.5 g/dL",
        "MCV: 70 fL",
        "Which is the cause?",
        "Option A",
        "Option B",
        "Option C",
        "Option D",
        "Option E",
        "ANSWER: A",
      ];
      const result = splitStemAndOptionTexts(paragraphs, 1, 10);
      expect(result.stemContinuations).toEqual([
        "Hemoglobin: 8.5 g/dL",
        "MCV: 70 fL",
        "Which is the cause?",
      ]);
      expect(result.optionTexts).toEqual([
        "Option A",
        "Option B",
        "Option C",
        "Option D",
        "Option E",
      ]);
    });
  });

  describe("findFirstKeyConceptIndex", () => {
    it("skips inline key concept text inside option explanations", () => {
      const paragraphs = [
        "Explanation",
        "(Option C) Impaired hemoglobin synthesis:",
        "Key concept: inline note",
        "(Option A) Hemolysis:",
        "Key Concept",
        "Summary text",
      ];
      expect(findFirstKeyConceptIndex(paragraphs, 1)).toBe(4);
    });
  });

  describe("findPrimaryKeyConceptIndex", () => {
    it("prefers key concept heading before metadata over later table-section label", () => {
      const paragraphs = [
        "Explanation",
        "(Option A) Correct:",
        "Key Concept of MCQ",
        "Short summary",
        "Category: FCPS-1/ JCAT",
        "Topic: Asthma",
        "Key Concept",
        "Longer table-section summary",
        "Feature",
      ];
      expect(findPrimaryKeyConceptIndex(paragraphs, 0)).toBe(2);
    });
  });

  describe("isClassicTriadHeadingLine", () => {
    it("matches common triad heading variants", () => {
      expect(isClassicTriadHeadingLine("Classic Triad in Stem (typical for ACS):")).toBe(true);
      expect(isClassicTriadHeadingLine("Classic Triad Identified in This Stem")).toBe(true);
      expect(isClassicTriadHeadingLine("Psoriasis Morphological Triad:")).toBe(true);
    });
  });
});
