/**
 * Two repairs of existing questions:
 *  - a question that is in the bank more than once stays visible once; the other copies
 *    become inactive (nothing is deleted, so past results keep them)
 *  - "Title MUST-KNOW | HIGH-YIELD Q 21:" goes from the start of a question's text
 *
 *   node dist/tidy-question-bank.cjs            shows what would change
 *   node dist/tidy-question-bank.cjs --backup   prints the current rows as JSON
 *   node dist/tidy-question-bank.cjs --apply    makes the change, all or nothing
 */
const { PrismaClient } = require("@prisma/client");
const { removeQuestionHeading } = require("./common/utils/question-heading.util");

const TAG = "__questionId:";
const MAIN_PACK = "fcps-medicine-and-allied";
const visible = (value) =>
  String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, "");
const letters = (value) => visible(value).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const numberOf = (q) => {
  const tag = (Array.isArray(q.tags) ? q.tags : []).find((t) => typeof t === "string" && t.startsWith(TAG));
  return tag ? tag.slice(TAG.length) : "";
};
const stemOf = (q) => q.questionStemBlocks.map((b) => b.data?.html ?? b.data?.markdown ?? "").join(" ") || q.question;
const cleanData = (data) =>
  data && typeof data === "object" && !Array.isArray(data)
    ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "string" ? removeQuestionHeading(v) : v]))
    : data;
const HEADING = /MUST-KNOW\|HIGH-YIELD/;
/** The new text is the end of the old one, and only a heading is missing. */
const onlyHeadingGone = (before, after) => {
  const [a, b] = [visible(before), visible(after)];
  return a === b || (b.length > 40 && a.endsWith(b) && /^.{0,200}MUST-KNOW\|HIGH-YIELD(Q\d{1,3}:)?$/.test(a.slice(0, -b.length)));
};

(async () => {
  const prisma = new PrismaClient();
  try {
    const questions = await prisma.question.findMany({
      select: {
        id: true,
        question: true,
        tags: true,
        isActive: true,
        isDemo: true,
        demoPack: true,
        createdAt: true,
        updatedAt: true,
        system: { select: { name: true } },
        topic: { select: { name: true } },
        choices: { select: { text: true, isCorrect: true } },
        questionStemBlocks: { select: { id: true, data: true, updatedAt: true }, orderBy: { order: "asc" } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    // Same Question Id, same text, same options and same right answer.
    const groups = new Map();
    for (const q of questions.filter((q) => q.isActive && numberOf(q))) {
      const options = q.choices.map((c) => letters(c.text) + (c.isCorrect ? "+" : "-")).sort();
      const key = [numberOf(q), letters(removeQuestionHeading(stemOf(q))), ...options].join("|");
      groups.set(key, [...(groups.get(key) ?? []), q]);
    }
    // The copy in the free sample stays; otherwise the oldest.
    const rank = (q) => (q.isDemo ? (q.demoPack === MAIN_PACK ? 0 : 1) : 2);
    const repeats = [...groups.values()]
      .filter((g) => g.length > 1)
      .map((g) => [...g].sort((a, b) => rank(a) - rank(b)))
      .map(([keep, ...hide]) => ({ keep, hide }));
    const hidden = repeats.flatMap((r) => r.hide);

    const headings = questions
      .map((q) => ({
        q,
        text: removeQuestionHeading(q.question),
        blocks: q.questionStemBlocks.map((b) => ({ ...b, next: cleanData(b.data) })),
      }))
      .filter(({ q, text, blocks }) => text !== q.question || blocks.some((b) => JSON.stringify(b.next) !== JSON.stringify(b.data)));

    if (process.argv.includes("--backup")) {
      const ids = new Set([...hidden.map((q) => q.id), ...headings.map(({ q }) => q.id)]);
      console.log(JSON.stringify(questions.filter((q) => ids.has(q.id))));
      return;
    }

    console.log(`REPEATED: ${repeats.length} questions, ${hidden.length} extra copies to hide`);
    for (const { keep, hide } of repeats) {
      const samples = hide.filter((q) => q.isDemo).map((q) => q.demoPack);
      console.log(
        `  ${numberOf(keep)}  ${keep.system?.name ?? "-"}  keep ${keep.id}  hide ${hide.map((q) => q.id).join(", ")}` +
          (samples.length ? `  (a hidden copy is in the sample: ${samples.join(", ")})` : ""),
      );
    }
    console.log(`HEADINGS: ${headings.length} questions`);
    for (const { q, text } of headings) {
      console.log(`  ${numberOf(q)}${q.isActive ? "" : " (inactive)"}  now starts: ${text.replace(/\s+/g, " ").slice(0, 70)}`);
    }

    const wrong = headings.filter(
      ({ q, text, blocks }) =>
        !onlyHeadingGone(q.question, text) ||
        blocks.some((b) => Object.keys(b.data).some((k) => typeof b.data[k] === "string" && !onlyHeadingGone(b.data[k], b.next[k]))),
    );
    const missed = questions.filter(
      (q) => !headings.some((h) => h.q === q) && HEADING.test(visible(q.question + " " + stemOf(q))),
    );
    if (wrong.length || missed.length) {
      console.log(`STOPPED, nothing changed. Look at: ${[...wrong.map((h) => h.q.id), ...missed.map((q) => q.id)].join(", ")}`);
      process.exitCode = 1;
      return;
    }
    if (!process.argv.includes("--apply")) {
      console.log("Check passed. Nothing changed yet.");
      return;
    }

    await prisma.$transaction([
      ...hidden.map((q) =>
        prisma.question.update({
          where: { id: q.id },
          data: { isActive: false, updatedAt: q.updatedAt },
          select: { id: true },
        }),
      ),
      ...headings.flatMap(({ q, text, blocks }) => [
        prisma.question.update({
          where: { id: q.id },
          data: { question: text, updatedAt: q.updatedAt },
          select: { id: true },
        }),
        ...blocks.map((b) =>
          prisma.questionStemBlock.update({
            where: { id: b.id },
            data: { data: b.next, updatedAt: b.updatedAt },
            select: { id: true },
          }),
        ),
      ]),
    ]);
    console.log(`DONE: ${hidden.length} COPIES HIDDEN, ${headings.length} HEADINGS REMOVED`);
  } finally {
    await prisma.$disconnect();
  }
})().catch((error) => {
  console.error("FAILED, nothing changed:", error.message);
  process.exitCode = 1;
});
