import { QuestionCache } from "./question-cache.util";

describe("QuestionCache", () => {
  let time = 0;
  let loads: string[][] = [];
  let cache: QuestionCache<{ id: string }>;
  const load = async (ids: string[]) => {
    loads.push(ids);
    return ids.filter((id) => id !== "gone").map((id) => ({ id }));
  };
  const get = async (...ids: string[]) => (await cache.getMany(ids, load)).map((q) => q.id);

  beforeEach(() => {
    time = 100_000;
    loads = [];
    cache = new QuestionCache(() => time);
  });

  it("keeps the asked order and loads only what is missing", async () => {
    expect(await get("b", "a")).toEqual(["b", "a"]);
    expect(await get("a", "gone", "c", "b")).toEqual(["a", "c", "b"]);
    expect(loads).toEqual([["b", "a"], ["gone", "c"]]);
  });

  it("forgets a question after a minute", async () => {
    await get("a");
    time += 60_001;
    await get("a");
    expect(loads).toHaveLength(2);
  });

  it("drops everything on an edit and keeps nothing until its transaction is over", async () => {
    await get("a");
    cache.onDatabaseAction("ExplanationBlock", "createMany");
    await get("a");
    await get("a");
    expect(loads).toHaveLength(3);
    time += 10_000;
    await get("a");
    await get("a");
    expect(loads).toHaveLength(4);
  });

  it("does not keep what was read while an edit came in", async () => {
    await cache.getMany(["a"], async (ids) => {
      cache.onDatabaseAction("Question", "update");
      time += 10_000;
      return load(ids);
    });
    await get("a");
    expect(loads).toHaveLength(2);
  });

  it("ignores reads and other tables", async () => {
    await get("a");
    cache.onDatabaseAction("Question", "findMany");
    cache.onDatabaseAction("QuestionPaperQuestion", "update");
    cache.onDatabaseAction(undefined, "executeRaw");
    await get("a");
    expect(loads).toHaveLength(1);
  });
});
