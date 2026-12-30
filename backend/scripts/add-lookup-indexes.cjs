/**
 * Adds the lookup indexes the database is missing. It only adds indexes: no row is read out,
 * changed or deleted, and the site stays usable meanwhile. Running it again does nothing.
 *
 *   node scripts/add-lookup-indexes.cjs          adds them
 *   node scripts/add-lookup-indexes.cjs --check  only lists what is missing
 */
const { PrismaClient } = require("@prisma/client");

// The busiest tables first. Same names as in prisma/schema.
const INDEXES = [
  ["question_papers", "userId", "createdAt"],
  ["question_paper_questions", "questionId"],
  ["explanation_blocks", "questionId", "order"],
  ["explanation_blocks", "perAnswerId", "order"],
  ["question_stem_blocks", "questionId", "order"],
  ["notifications", "userId", "isRead"],
  ["notifications", "userId", "createdAt"],
  ["questions", "categoryId"],
  ["questions", "productId"],
  ["questions", "systemId"],
  ["questions", "topicId"],
  ["user_points", "total"],
  ["user_achievements", "achievementId"],
  ["user_roles", "roleId"],
  ["study_tasks", "studyPlanId"],
  ["study_group_posts", "authorId"],
  ["products", "categoryId"],
  ["billing_subscriptions", "planId"],
  ["billing_subscriptions", "couponId"],
  ["billing_payments", "subscriptionId"],
  ["billing_invoices", "subscriptionId"],
  ["chat_messages", "chatRoomId", "createdAt"],
  ["chat_messages", "senderId"],
  ["chat_participants", "userId"],
  ["feedback_replies", "authorId"],
  ["feedback_tickets", "assigneeId"],
  ["institution_managers", "institutionId"],
  ["question_review_bundle_items", "questionId"],
  ["question_review_responses", "questionId"],
];

async function main() {
  const checkOnly = process.argv.includes("--check");
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.$queryRawUnsafe(
      "SELECT DISTINCT table_name AS t, index_name AS i FROM information_schema.statistics WHERE table_schema = DATABASE()"
    );
    const existing = new Set(rows.map((r) => `${r.t}.${r.i}`));
    let added = 0;
    for (const [table, ...columns] of INDEXES) {
      const name = `${table}_${columns.join("_")}_idx`;
      if (existing.has(`${table}.${name}`)) continue;
      added++;
      if (checkOnly) {
        console.log("missing", name);
        continue;
      }
      const list = columns.map((c) => `\`${c}\``).join(", ");
      // Refuses to run instead of blocking the table, should the database not support it.
      await prisma.$executeRawUnsafe(
        `ALTER TABLE \`${table}\` ADD INDEX \`${name}\` (${list}), ALGORITHM=INPLACE, LOCK=NONE`
      );
      console.log("added", name);
    }
    console.log(checkOnly ? `INDEXES MISSING: ${added}` : `INDEXES READY: ${added} added, ${INDEXES.length - added} already there`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("INDEXES FAILED:", error.message);
  process.exit(1);
});
