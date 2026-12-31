import {
  ListedQuestion,
  questionIdOf,
  searchWhere,
  searchWords,
  sortByQuestionId,
  sortLikeSourceFiles,
} from "./question-list.util";

const q = (number: string, system = "", topic = ""): ListedQuestion => ({
  id: `${number || "none"}-${topic}`,
  tags: number ? ["x", `__questionId:${number}`] : [],
  createdAt: new Date(0),
  product: { name: "Medicine" },
  system: system ? { name: system, product: null } : null,
  topic: topic ? { name: topic } : null,
  subtopic: null,
});
const numbers = (list: ListedQuestion[]) => list.map((x) => questionIdOf(x.tags));

describe("question list", () => {
  it("orders by system, topic and Question Id as in the source files", () => {
    const list = [
      q("503074", "Endocrinology", "Diabetes"),
      q("502103", "CVS", "Angina"),
      q("503031", "Endocrinology", "Thyroid"),
      q("502049", "CVS", "Chest pain"),
      q("501016", "Hematology", "Anemia"),
      q("502048", "CVS", "Chest pain"),
    ];
    expect(numbers(sortLikeSourceFiles(list))).toEqual([
      "501016", "502048", "502049", "502103", "503031", "503074",
    ]);
  });

  it("keeps a topic together and puts what is missing last", () => {
    const list = [
      q(""),
      q("9"),
      q("512040", "CVS", "ACS"),
      q("502103", "CVS", "Angina"),
      q("502121", "CVS", "ACS"),
      q("", "CVS", "ACS"),
    ];
    expect(numbers(sortLikeSourceFiles(list))).toEqual(["502103", "502121", "512040", "", "9", ""]);
  });

  it("keeps a short number beside its neighbours", () => {
    const list = [q("52240", "Liver", "Jaundice"), q("522039", "Liver", "Jaundice"), q("501016", "Blood", "Anemia")];
    expect(numbers(sortLikeSourceFiles(list))).toEqual(["501016", "522039", "52240"]);
  });

  it("sorts by Question Id both ways, without one last", () => {
    const list = [q("2"), q(""), q("1"), q("3")];
    expect(numbers(sortByQuestionId(list, "asc"))).toEqual(["1", "2", "3", ""]);
    expect(numbers(sortByQuestionId(list, "desc"))).toEqual(["3", "2", "1", ""]);
  });

  it("looks for every word on its own", () => {
    expect(searchWords("  knee   pain ")).toEqual(["knee", "pain"]);
    expect(searchWords("   ")).toEqual([]);
    const where = searchWhere(["5021"], new Map([["5021", ["a"]]]));
    expect(where).toHaveLength(1);
    expect(where[0].OR).toContainEqual({ id: { in: ["a"] } });
    expect(JSON.stringify(where)).not.toContain("explanation");
    expect(JSON.stringify(searchWhere(["x"], new Map(), true))).toContain("explanation");
  });
});
