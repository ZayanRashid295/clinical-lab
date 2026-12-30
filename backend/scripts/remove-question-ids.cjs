/**
 * Takes "(Question Id: 512021)" out of the text of existing questions. The id stays with
 * the question's tags, where the software reads it. Nothing else of a question changes.
 *
 *   node dist/remove-question-ids.cjs            shows what would change
 *   node dist/remove-question-ids.cjs --backup   prints the current rows as JSON
 *   node dist/remove-question-ids.cjs --apply    makes the change, all or nothing
 */
const { PrismaClient } = require("@prisma/client");
const { withoutQuestionIdInText, questionIdInText } = require("./common/utils/question-id-text.util");

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
const ID = /\(?\s*Question\s*\(?\s*ID\s*:\s*[A-Z]{0,4}-?\d+[\s)]{0,3}/gi;
/** Only what a reader sees, without spaces. */
const visible = (value) =>
  String(value ?? "")
    .replace(/<[^>]*>|\*\*/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name) => NAMED[name])
    .replace(/\s+/g, "");
const strings = (value) =>
  typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
const onlyIdGone = (before, after) => {
  const [a, b] = [strings(before), strings(after)];
  return a.length === b.length && a.every((text, i) => visible(text).replace(ID, "") === visible(b[i]));
};

(async () => {
  const prisma = new PrismaClient();
  try {
    const questions = await prisma.question.findMany({
      select: {
        id: true,
        question: true,
        tags: true,
        updatedAt: true,
        questionStemBlocks: { select: { id: true, data: true, updatedAt: true } },
      },
    });
    const changes = questions
      .map((before) => ({ before, after: withoutQuestionIdInText(before) }))
      .filter(({ before, after }) => before !== after);

    if (process.argv.includes("--backup")) {
      console.log(JSON.stringify(changes.map(({ before }) => before)));
      return;
    }

    const wrong = changes.filter(
      ({ before, after }) =>
        !onlyIdGone(before.question, after.question) ||
        before.questionStemBlocks.some((b, i) => !onlyIdGone(b.data, after.questionStemBlocks[i].data)) ||
        [after.question, ...after.questionStemBlocks.flatMap((b) => strings(b.data))].some(questionIdInText) ||
        !visible(after.question),
    );
    const newTags = changes.filter(({ before, after }) => before.tags !== after.tags).length;
    console.log(
      `${questions.length} questions, ${changes.length} show a Question Id in their text, ` +
        `${newTags} of those did not have it in their id field yet`,
    );
    if (wrong.length) {
      console.log(`STOPPED, nothing changed. Look at: ${wrong.map((c) => c.before.id).join(", ")}`);
      process.exitCode = 1;
      return;
    }
    if (!process.argv.includes("--apply")) {
      console.log("Check passed: only the ids would go. Nothing changed yet.");
      return;
    }

    await prisma.$transaction(
      changes.flatMap(({ before, after }) => [
        prisma.question.update({
          where: { id: before.id },
          data: {
            question: after.question,
            ...(before.tags !== after.tags ? { tags: after.tags } : {}),
            updatedAt: before.updatedAt,
          },
          select: { id: true },
        }),
        ...before.questionStemBlocks.flatMap((block, i) =>
          JSON.stringify(block.data) === JSON.stringify(after.questionStemBlocks[i].data)
            ? []
            : prisma.questionStemBlock.update({
                where: { id: block.id },
                data: { data: after.questionStemBlocks[i].data, updatedAt: block.updatedAt },
                select: { id: true },
              }),
        ),
      ]),
    );
    console.log(`QUESTION IDS REMOVED FROM ${changes.length} QUESTIONS`);
  } finally {
    await prisma.$disconnect();
  }
})().catch((error) => {
  console.error("FAILED, nothing changed:", error.message);
  process.exitCode = 1;
});
