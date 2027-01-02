import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { CreateConversationDto, SendMessageDto, UpdateConversationDto } from "./dto/ai-tutor.dto";
import { ExplanationSearchService } from "./explanation-search.service";
import { containsQuestion, htmlToText, knowledgeOnly, passagesOf, searchWords } from "./passages.util";
import { Student } from "./student-analysis.service";
import { AnswerRow, Area, breakdown, findArea, inArea, openMistakes, score, trend } from "./student-analysis.util";
import { OPEN_EXAM_REPLY, TutorBrainService } from "./tutor-brain.service";

const cvs = { id: "cvs", name: "Cardiovascular System (CVS)" };
const git = { id: "git", name: "Gastroenterology (GIT)" };
const row = (questionId: string, correct: boolean, over: Partial<AnswerRow> = {}): AnswerRow => ({
  questionId,
  paperId: "p1",
  correct,
  at: new Date("2026-12-01"),
  exams: [{ id: "fcps", name: "FCPS-1" }],
  system: cvs,
  topic: { id: "hf", name: "Heart failure" },
  subtopic: null,
  ...over,
});
const many = (n: number, right: number, over: Partial<AnswerRow> = {}) =>
  Array.from({ length: n }, (_, i) => row(`${over.paperId ?? "p1"}-${over.system?.id ?? "cvs"}-${i}`, i < right, over));

describe("student analysis", () => {
  it("puts the weakest area first, and areas with few answers last", () => {
    const rows = [
      ...many(10, 8),
      ...many(5, 1, { system: git }),
      ...many(2, 0, { system: { id: "derm", name: "Dermatology" } }),
    ];
    expect(breakdown(rows, "system").map((a) => [a.id, a.percent, a.enough])).toEqual([
      ["git", 20, true],
      ["cvs", 80, true],
      ["derm", 0, false],
    ]);
    expect(score([])).toEqual({ answered: 0, correct: 0, percent: 0, enough: false });
  });

  it("counts a question in every exam it belongs to", () => {
    const both = { exams: [{ id: "fcps", name: "FCPS-1" }, { id: "mdms", name: "MDMS-1" }] };
    expect(breakdown(many(6, 3, both), "exam").map((a) => [a.id, a.answered])).toEqual([["fcps", 6], ["mdms", 6]]);
  });

  it("shows the trend oldest first, without tests of a few questions", () => {
    const rows = [
      ...many(5, 4, { paperId: "new", at: new Date("2026-12-20") }),
      ...many(5, 1, { paperId: "old", at: new Date("2026-12-10") }),
      ...many(2, 2, { paperId: "tiny", at: new Date("2026-12-15") }),
    ];
    expect(trend(rows).map((t) => t.percent)).toEqual([20, 80]);
  });

  it("keeps a mistake only until the question is answered right", () => {
    const later = { at: new Date("2026-12-09") };
    const found = openMistakes([row("a", false), row("a", false, later), row("b", false), row("b", true, later)]);
    expect(found.map((m) => [m.latest.questionId, m.timesWrong])).toEqual([["a", 2]]);
  });

  it("understands the names people use", () => {
    const areas: Area[] = [
      { level: "system", ...cvs },
      { level: "system", id: "hep", name: "Hepatobiliary & Pancreatic Diseases" },
      { level: "topic", id: "hf", name: "Heart failure" },
      { level: "topic", id: "ahf", name: "Acute heart failure" },
    ];
    expect(findArea(areas, "CVS")?.id).toBe("cvs");
    expect(findArea(areas, "cardiovascular")?.id).toBe("cvs");
    expect(findArea(areas, "heart failure")?.id).toBe("hf");
    expect(findArea(areas, "the system")).toBeNull();
    expect(findArea(areas, "football")).toBeNull();
    expect(inArea(many(3, 1), areas[2])).toHaveLength(3);
    expect(inArea(many(3, 1), areas[3])).toHaveLength(0);
  });
});

describe("explanation passages", () => {
  const source = {
    explanation: null,
    system: cvs.name,
    topic: "Heart failure",
    choices: [{ text: "Furosemide", order: 0 }, { text: "Digoxin", order: 1 }],
    blocks: [{ data: { html: "<p>Loop diuretics relieve congestion.</p><table><tr><td><p>Drug</p></td><td><p>Use</p></td></tr></table>" } }],
    perAnswer: [
      { choiceLabel: "B", blocks: [{ data: { html: "<p>Used for rate control.</p>" } }] },
      { choiceLabel: "A", blocks: [{ data: { placeholder: true } }] },
    ],
  };

  it("takes text and tables, and marks what explains an answer", () => {
    const [general, answer, ...rest] = passagesOf(source);
    expect(general.text).toBe("Loop diuretics relieve congestion.\nDrug | Use");
    expect([general.aboutAnswer, answer.aboutAnswer, rest.length]).toEqual([false, true, 0]);
    expect(answer.text).toBe("Digoxin: Used for rate control.");
  });

  it("changes the fingerprint when the text or its place changes", () => {
    const hash = passagesOf(source)[0].hash;
    expect(passagesOf(source)[0].hash).toBe(hash);
    expect(passagesOf({ ...source, topic: "Shock" })[0].hash).not.toBe(hash);
  });

  it("cuts long texts without losing any", () => {
    const line = "Heart failure reduces cardiac output. ".repeat(90);
    const pieces = passagesOf({ ...source, perAnswer: [], blocks: [{ data: { html: `<p>${line}</p>` } }] });
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((p) => p.text.length <= 1400)).toBe(true);
    expect(pieces.map((p) => p.text).join(" ").match(/output/g)).toHaveLength(90);
  });

  it("keeps signs like < in medical values", () => {
    expect(htmlToText("<p>EF &lt; 40% &amp; BNP > 100</p>")).toBe("EF < 40% & BNP > 100");
  });

  it("leaves only the medicine of a question the student hasn't done", () => {
    const text = "Keywords in the Stem\nThis patient has oedema.\nLoop diuretics relieve congestion.\nOption B is correct.";
    expect(knowledgeOnly(text)).toBe("Loop diuretics relieve congestion.");
  });

  it("recognises a question of an open exam, but not an ordinary one on its topic", () => {
    const stem =
      "<p>A 60-year-old woman presents with sudden chest pain radiating to her left arm, sweating and raised troponin without ST elevation. What is the most likely diagnosis?</p>";
    expect(containsQuestion(`help: ${htmlToText(stem)}`, [stem])).toBe(true);
    expect(containsQuestion("60 year old woman sudden chest pain radiating left arm sweating raised troponin", [stem])).toBe(true);
    expect(containsQuestion("What does a raised troponin mean in chest pain?", [stem])).toBe(false);
    expect(containsQuestion("hello", [stem, ""])).toBe(false);
  });

  it("compares words without their plural", () => {
    expect(searchWords("The Diuretics and the kidneys, diagnosis")).toEqual(["diuretic", "kidney", "diagnosis"]);
  });
});

const student = (over: Partial<Student> = {}): Student => ({
  userId: "me",
  rows: many(6, 2),
  done: new Set(["q1"]),
  blocked: new Set<string>(),
  openExamStems: [],
  ...over,
});

describe("explanation search", () => {
  const place = { system: cvs, topic: { name: "Heart failure", system: cvs } };
  const passage = (questionId: string, text: string, aboutAnswer = false) => ({ questionId, text, aboutAnswer, embedding: null });
  const service = async () => {
    const prisma: any = {
      aiTutorPassage: {
        findMany: async () => [
          passage("q1", "Furosemide is a loop diuretic that relieves congestion in heart failure."),
          passage("q1", "Digoxin: a cardiac glycoside used for rate control, not first line.", true),
          passage("q2", "Spironolactone lowers mortality in heart failure with reduced ejection fraction."),
          passage("q2", "Spironolactone: the correct choice, because it blocks aldosterone receptors.", true),
        ],
      },
      question: { findMany: async () => ["q1", "q2"].map((id) => ({ id, ...place })) },
    };
    const search = new ExplanationSearchService(prisma, { isConfigured: false } as any, {} as any);
    await (search as any).load();
    return search;
  };
  const ids = (found: { questionId: string; text: string }[]) => found.map((f) => f.questionId);

  it("finds the passage that fits", async () => {
    const [best] = await (await service()).search("loop diuretics", student());
    expect(best.text).toContain("Furosemide");
  });

  it("explains answer choices only of questions the student has done", async () => {
    const search = await service();
    const found = await search.search("digoxin spironolactone aldosterone", student());
    expect(found.some((f) => f.text.startsWith("Digoxin"))).toBe(true);
    expect(found.some((f) => f.text.includes("correct choice"))).toBe(false);
  });

  it("never uses a question of an open exam", async () => {
    const search = await service();
    expect(ids(await search.search("heart failure", student({ blocked: new Set(["q2"]) })))).not.toContain("q2");
  });
});

describe("tutor replies", () => {
  const areas: Area[] = [{ level: "system", ...cvs }, { level: "topic", id: "hf", name: "Heart failure" }];
  const setUp = (replies: any[], me = student(), isConfigured = true) => {
    const requests: any[] = [];
    const analysis: any = {
      load: jest.fn(async () => me),
      areas: async () => areas,
      focus: () => ({ level: "topic", weak: [{ id: "hf", name: "Heart failure", percent: 33, answered: 6 }], strong: [] }),
      practice: jest.fn(async (_: string, area: Area) => ({ name: area.name, detail: "10 new questions", href: "/go" })),
      reviewLink: (_: Student, id: string) => (id === "q1" ? "/test-session/p1?question=q1" : null),
    };
    const gemini: any = {
      isConfigured,
      chatModel: "test",
      generate: async (request: any) => {
        requests.push(JSON.parse(JSON.stringify(request)));
        const parts = replies[requests.length - 1];
        if (parts instanceof Error) throw parts;
        return { content: { role: "model", parts }, tokensIn: 10, tokensOut: 5 };
      },
    };
    const explanations: any = {
      search: async () => [
        { questionId: "q1", text: "one", system: cvs.name, topic: "Heart failure" },
        { questionId: "q2", text: "two", system: cvs.name, topic: "Shock" },
      ],
    };
    return { brain: new TutorBrainService(analysis, explanations, gemini), requests, analysis };
  };
  const ask = (content: string) => [{ role: "USER", content }];
  const call = (name: string, args: object = {}) => ({ functionCall: { id: "c1", name, args }, thoughtSignature: "sig" });

  it("looks things up, sends the AI's own part back unchanged, and shows the chart", async () => {
    const { brain, requests } = setUp([[call("scores", { level: "topic", within: "CVS" })], [{ text: "You are at 33%." }]]);
    const reply = await brain.reply("me", ask("How am I doing in CVS?"));
    expect(reply).toMatchObject({ text: "You are at 33%.", answered: true, tokensIn: 20, tokensOut: 10 });
    expect(reply.attachments).toMatchObject([{ type: "scores", rows: [{ name: "Heart failure", percent: 33, answered: 6 }] }]);
    expect(requests[1].contents[1].parts[0].thoughtSignature).toBe("sig");
    expect(requests[1].contents[2].parts[0].functionResponse).toMatchObject({ id: "c1", name: "scores" });
  });

  it("lists only the sources it used, and links only to questions the student has done", async () => {
    const { brain } = setUp([[call("search_explanations", { query: "x" })], [{ text: "Water follows salt [S1, S2] \u2014 always [S9]." }]]);
    const reply = await brain.reply("me", ask("Why diuretics?"));
    expect(reply.text).toBe("Water follows salt, always.");
    expect(reply.attachments).toEqual([
      { type: "sources", items: [{ label: "Heart failure", href: "/test-session/p1?question=q1" }, { label: "Shock", href: null }] },
    ]);
  });

  it("keeps what the AI writes while it still looks things up", async () => {
    const { brain } = setUp([[{ text: "You are at 33%." }, call("practice_test")], [{ text: "note", thought: true }, { text: "Start below." }]]);
    expect((await brain.reply("me", ask("How am I doing?"))).text).toBe("You are at 33%.\n\nStart below.");
  });

  it("asks once more when the reply is empty, then gives up", async () => {
    const twice = setUp([[], [{ text: "Hello." }]]);
    expect((await twice.brain.reply("me", ask("hi"))).text).toBe("Hello.");
    const never = setUp([[], []]);
    expect((await never.brain.reply("me", ask("hi"))).answered).toBe(false);
    expect(never.requests).toHaveLength(2);
  });

  describe("a reply that names a button", () => {
    const promise = [{ text: "You are at 33%. Start with the button below.\n\nKeep going!" }];

    it("is left alone when the button is there", async () => {
      const { brain, requests } = setUp([[call("practice_test")], promise]);
      expect((await brain.reply("me", ask("How am I doing?"))).text).toContain("button below");
      expect(requests).toHaveLength(2);
    });

    it("is written again when there is none, now with the button", async () => {
      const { brain } = setUp([promise, [call("practice_test")], [{ text: "You are at 33%. Use the button." }]]);
      const reply = await brain.reply("me", ask("How am I doing?"));
      expect(reply.text).toBe("You are at 33%. Use the button.");
      expect(reply.attachments.map((a) => a.type)).toEqual(["practice"]);
    });

    it("loses that sentence when the AI insists, fails or says nothing", async () => {
      for (const next of [[promise], [new Error("busy")], [[], []]]) {
        const { brain } = setUp([promise, ...next]);
        expect(await brain.reply("me", ask("How am I doing?"))).toMatchObject({
          text: "You are at 33%.\n\nKeep going!",
          answered: true,
          attachments: [],
        });
      }
    });
  });

  it("says when an answer is general knowledge", async () => {
    const { brain } = setUp([[call("search_explanations", { query: "x" })], [{ text: "In general, yes." }]]);
    expect((await brain.reply("me", ask("?"))).attachments).toEqual([{ type: "general" }]);
  });

  it("takes the student from the login, whatever the AI asks for", async () => {
    const { brain, analysis } = setUp([[call("practice_test", { userId: "someone-else", area: "heart failure" })], [{ text: "Go." }]]);
    await brain.reply("me", ask("practice"));
    expect(analysis.load).toHaveBeenCalledWith("me");
    expect(analysis.practice).toHaveBeenCalledWith("me", expect.objectContaining({ id: "hf" }));
  });

  it("doesn't pass on a question of an open exam, now or later", async () => {
    const stem = "A tall man has sudden tearing chest pain radiating to the back with unequal pulses. Which investigation?";
    const { brain, requests } = setUp([[{ text: "Sure." }]], student({ openExamStems: [stem] }));
    expect((await brain.reply("me", ask(stem))).text).toBe(OPEN_EXAM_REPLY);
    expect(requests).toHaveLength(0);
    await brain.reply("me", [...ask(stem), { role: "ASSISTANT", content: OPEN_EXAM_REPLY }, ...ask("so what is it?")]);
    expect(JSON.stringify(requests)).not.toContain("tearing");
  });

  it("sends a history that begins with the student, however long the chat is", async () => {
    const { brain, requests } = setUp([[{ text: "Yes." }]]);
    const chat = Array.from({ length: 31 }, (_, i) => ({ role: i % 2 ? "ASSISTANT" : "USER", content: `m${i}` }));
    await brain.reply("me", chat);
    const { contents } = requests[0];
    expect([contents[0].role, contents[0].parts[0].text]).toEqual(["user", "m20"]);
    expect(contents[contents.length - 1].parts[0].text).toBe("m30");
  });

  it("stops looking things up after a few rounds", async () => {
    const { brain, requests } = setUp([...Array(4).fill([call("nothing")]), [{ text: "Done." }]]);
    expect((await brain.reply("me", ask("loop"))).text).toBe("Done.");
    expect(requests.map((r) => r.mayCall)).toEqual([true, true, true, true, false]);
  });

  it("still shows the results when the AI fails or is missing, and doesn't count the message", async () => {
    for (const { brain } of [setUp([new Error("busy")]), setUp([], student(), false)]) {
      const reply = await brain.reply("me", ask("hi"));
      expect(reply.answered).toBe(false);
      expect(reply.attachments.map((a) => a.type)).toEqual(["scores", "practice"]);
    }
  });
});

describe("what a student can send", () => {
  const check = (dto: any, body: object) => {
    const value: any = plainToInstance(dto, body);
    return { value, refused: validateSync(value).length > 0 };
  };

  it("refuses blank and too long messages, and keeps the rest as typed", () => {
    for (const content of ["", "  \n\t", "x".repeat(4001), 5, null]) {
      expect(check(SendMessageDto, { content }).refused).toBe(true);
    }
    expect(check(SendMessageDto, { content: " two\nlines \u{1FAC0} " })).toMatchObject({
      refused: false,
      value: { content: " two\nlines \u{1FAC0} " },
    });
  });

  it("leaves out half an emoji, which the database can't save", () => {
    expect(check(SendMessageDto, { content: "broken \ud83e end" }).value.content).toBe("broken  end");
  });

  it("refuses a title, pin or archive without a value, and a title that doesn't fit", () => {
    for (const body of [{ title: null }, { title: " " }, { title: "x".repeat(192) }, { pinned: null }, { archive: null }]) {
      expect(check(UpdateConversationDto, body).refused).toBe(true);
    }
    for (const body of [{}, { title: " Shock " }, { archive: false }]) {
      expect(check(UpdateConversationDto, body).refused).toBe(false);
    }
    expect(check(CreateConversationDto, {}).refused).toBe(false);
  });
});
