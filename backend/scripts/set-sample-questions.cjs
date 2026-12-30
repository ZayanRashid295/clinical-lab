/**
 * The free samples of FCPS-1 and MDMS-1: 5 questions of each system in each, none in both.
 * Also gives the MDMS category its new name, MDMS-1. Nothing else of a question changes.
 *
 *   node dist/set-sample-questions.cjs            shows what would change
 *   node dist/set-sample-questions.cjs --backup   prints the current state as JSON
 *   node dist/set-sample-questions.cjs --apply    makes the change, all or nothing
 */
const { PrismaClient } = require("@prisma/client");

const PER_SYSTEM = 5;
const SYSTEMS = 11;
const SAMPLES = {
  "fcps-medicine-and-allied": [
    // Cardiovascular System (CVS)
    "cmqy1mglg00tez0tqcq2jpggv", // 502048
    "cmqy19wxo00onz0tqy0zzcyiu", // 502120
    "cmrqcft5x000hnrmebd3xrmkq", // 502148
    "cmqy46a1q039cz0tq0ips6rz6", // 502175
    "cmqy1aizu00plz0tqmd98c30y", // 502121
    // Central Nervous System (CNS)
    "q4273a1a325ff79a20f2bd5e2", // 504109
    "qe2a7c2fe4cdfedc8350b1caa", // 504110
    "q9c3aff902381c1bd0efc3fff", // 504111
    "q5b5534400c7b4b8511fbbd40", // 504112
    "q1f367327aa030c10419dd735", // 504113
    // Dermatology
    "cmqy3ydo902y4z0tqx5s0krtg", // 515004
    "cmqy38dlm01vsz0tqyz7s6pff", // 515017
    "cmqy3yu0602z1z0tqyisouae0", // 515005
    "cmqy3b10201xoz0tq6f8xjpmc", // 515019
    "cmqy3z7hh0300z0tqv9dhoo3m", // 515006
    // Endocrinology
    "cmrqcgo4m002snrmec9uylo5v", // 503074
    "q2d8d8beb204ef8c30e3ad598", // 503084
    "q536ec6602659115b3731d5c8", // 503085
    "q70347b8f123ad716bd69e953", // 503086
    "qa7f8ffcc29f5b8f4eddd487c", // 503087
    // Gastroenterology (GIT)
    "cmqy3irof027lz0tqxjlxb9lc", // 506038
    "cmqy3ja3q028pz0tqf0hwnfkc", // 506039
    "cmqy3juzk029nz0tquxuza0p0", // 506040
    "cmqy3kd4e02aqz0tqh1nfwart", // 506042
    "cmqy3krmu02buz0tqj7kr05ym", // 506043
    // Hematology
    "cmqy2j4ol014tz0tqcy6tb6bu", // 501016
    "cmqy2k7n7015rz0tqwotqrx5d", // 501017
    "cmqy2kqfp016pz0tqmooc1szb", // 501018
    "cmqy2l639017nz0tqq7t83vzi", // 501019
    "cmqy2lm5b018lz0tqiu9yura4", // 501020
    // Hepatobiliary & Pancreatic Diseases
    "cmrqchzro006xnrme48faen57", // 522005
    "cmshvxh8201zayr1w2qdfz8cm", // 522013
    "cmshwdixy0239yr1w3g56g101", // 522022
    "cmshwv4jt02biyr1w4u9noqjj", // 522028
    "cmshc9eh400cxyr1wjs3p1ikp", // 522094
    // Infectious Diseases
    "cmrqch3cw003wnrmeuca7j1jj", // 512019
    "cmxxjux1400ksiyjyr3oh99xq", // 512025
    "cmxxkj1go00xiiyjyyopbsl11", // 512034
    "cmxxjg1j1003niyjyoj6nyuu3", // 512035
    "cmxxjgpmr004tiyjyoiud3rhi", // 512036
    // Nephrology
    "cmqy2puvx01biz0tqi0x7ul8t", // 507034
    "cmqy2qepl01cgz0tqoukti465", // 507035
    "cmqy2rd8k01ddz0tqfad5cqrx", // 507036
    "cmqy2rzkx01ebz0tqsqup1oy8", // 507037
    "cmqy2shck01f9z0tq6atqmjmf", // 507038
    // Pulmonology
    "cmqy31djt01kzz0tquhla1shw", // 505038
    "cmqy330je01obz0tqc4s84jm6", // 505041
    "cmqy31u8h01m3z0tqz6he5jo5", // 505039
    "cmqy33d6301pez0tqyp4dvkc4", // 505042
    "cmqy32az801n6z0tq9owpvh37", // 505040
    // Rheumatology
    "cmqy1yh6m012zz0tquh8wbr1e", // 514007
    "cmqy1tjvq00y8z0tq9kq6kta1", // 514008
    "cmqy1uh8700z8z0tqkxgj00cn", // 514009
    "cmqy1vba30106z0tqmukpvr8e", // 514010
    "cmqy1wyi00114z0tq8904igpy", // 514011
  ],
  "jcat-medicine-and-allied": [
    // Cardiovascular System (CVS)
    "cmrs1flfk000pl4ly3tidm6s5", // 502103
    "cmqy1hgns00qjz0tqdm1pmt5m", // 502122
    "cmqy46lpj03aaz0tqt21mjevr", // 502176
    "cmqy46wc603b8z0tqh6dcy3j6", // 502177
    "cmqy1n5hf00ucz0tqf0qycpjc", // 502049
    // Central Nervous System (CNS)
    "cmrs1jvbp00atl4ly6j1iczwg", // 504019
    "q5c4953c548de9d1ee541e831", // 504114
    "q27b6122e31b9a984ba71d947", // 504115
    "q187f69d33cbe6c7c9c7d3654", // 504116
    "qacb9deb9aab2241ef21bc1d3", // 504117
    // Dermatology
    "cmqy3zw9u030yz0tq9dyg4dyk", // 515007
    "cmqy3bkyy01ylz0tqr0tdwtdd", // 515020
    "cmrqchpjl005xnrmejxls5ne7", // 515009
    "cmqy3c3h901ziz0tqx5clm2eb", // 515021
    "cmqy3cngq020gz0tqtux1uhir", // 515022
    // Endocrinology
    "cmrs1hi3p004yl4lywq41kukp", // 503031
    "q74d2010c4f724a036e44de54", // 503088
    "q6ee1efa53a714b5cc3dbffd3", // 503089
    "qa8d9df9ed52f59b175500611", // 503090
    "q320ae9cb45946a20330d7c15", // 503091
    // Gastroenterology (GIT)
    "cmrs1jblq009ll4lyo40jjiog", // 506119
    "cmqy3lj4202cuz0tqhrmewokv", // 506044
    "cmqy3lyv102duz0tqotfsz6bq", // 506045
    "cmqy3mgzh02exz0tqcv98lhvf", // 506046
    "cmqy3nigr02fzz0tq7svj50ln", // 506047
    // Hematology
    "cmrs1g0on001pl4lyhg04hl2x", // 501024
    "cmqy2m17k019iz0tq51jd7zrn", // 501021
    "cmqy2mj5z01agz0tqecyjlw23", // 501022
    "q4c87045773ec2ccab6d074d3", // 501023
    "q52b6892c9a0509ab2d712d3d", // 501030
    // Hepatobiliary & Pancreatic Diseases
    "cmrs1iwfi008bl4lyse1s02n7", // 522067
    "cmshdc2z900p4yr1w8re6t4ys", // 522103
    "cmshdp5420116yr1wyrpe14ve", // 522113
    "cmshe2v0701ccyr1wednxvlus", // 522123
    "cmshajqx70022yr1wa36v8hw6", // 522178
    // Infectious Diseases
    "cmxxjhkby005ziyjyw1q7z61n", // 512037
    "cmxxjj8eg0087iyjy6jzxo95v", // 512039
    "cmxxk9c8l00tyiyjylimxf07q", // 512041
    "cmxxjluvu00ajiyjy8twzb332", // 512042
    "cmxxji07d0071iyjycqq8hgwl", // 512038
    // Nephrology
    "cmqy2tqdb01g7z0tq3yy3yybh", // 507039
    "cmqy2ucn001h5z0tq2tom410i", // 507040
    "cmqy2urnc01i2z0tqz51p23vh", // 507041
    "cmqy2v6ga01j0z0tqo9ymy549", // 507042
    "cmqy2voux01jyz0tq1beubwch", // 507043
    // Pulmonology
    "cmrs1gz6h003pl4lyrv2fa2u0", // 505052
    "cmqy33npo01qgz0tq4cr51awx", // 505043
    "cmqy341qm01rfz0tq4tjfdlho", // 505044
    "cmqy34iq701sjz0tq6wa3c4zn", // 505045
    "cmqy34zd101tmz0tqfxy748n6", // 505046
    // Rheumatology
    "cmrs1hy740062l4ly6e1g7p60", // 514076
    "cmqy1xjru0121z0tqv350lv9v", // 514012
    "q17c5ed0ac7eb713c1abb9cbe", // 514013
    "qa8bacd924d1c317a45e4deac", // 514014
    "q2b79680a0ce0ea3369615364", // 514016
  ],
};
const CATEGORY = { slug: "mdms", name: "MDMS-1" };

const letters = (value) =>
  String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

(async () => {
  const prisma = new PrismaClient();
  try {
    const packOf = new Map(Object.entries(SAMPLES).flatMap(([pack, ids]) => ids.map((id) => [id, pack])));
    const [questions, category] = await Promise.all([
      prisma.question.findMany({
        where: { OR: [{ isDemo: true }, { demoPack: { not: null } }, { id: { in: [...packOf.keys()] } }] },
        select: {
          id: true,
          question: true,
          isActive: true,
          isDemo: true,
          demoPack: true,
          updatedAt: true,
          system: { select: { name: true } },
        },
      }),
      prisma.category.findUnique({ where: { slug: CATEGORY.slug } }),
    ]);

    if (process.argv.includes("--backup")) {
      console.log(JSON.stringify({ category, questions: questions.map(({ system, question, ...q }) => q) }));
      return;
    }

    const problems = [];
    if (!category) problems.push("the MDMS category is missing");
    const chosen = questions.filter((q) => packOf.has(q.id));
    if (chosen.length !== PER_SYSTEM * SYSTEMS * 2) problems.push(`only ${chosen.length} of the chosen questions exist`);
    if (new Set(chosen.map((q) => letters(q.question))).size !== chosen.length) problems.push("a question is there twice");
    for (const q of chosen.filter((q) => !q.isActive)) problems.push(`${q.id} is inactive`);
    for (const pack of Object.keys(SAMPLES)) {
      const count = {};
      for (const q of chosen.filter((q) => packOf.get(q.id) === pack)) {
        const name = q.system?.name ?? "no system";
        count[name] = (count[name] ?? 0) + 1;
      }
      const before = questions.filter((q) => q.isActive && q.isDemo && q.demoPack === pack).length;
      console.log(`${pack}: ${before} questions now, ${SAMPLES[pack].length} after`);
      for (const [name, n] of Object.entries(count).sort()) console.log(`  ${n}  ${name}`);
      if (Object.keys(count).length !== SYSTEMS || Object.values(count).some((n) => n !== PER_SYSTEM)) {
        problems.push(`${pack} doesn't have ${PER_SYSTEM} questions in each of ${SYSTEMS} systems`);
      }
    }
    const changes = questions
      .map((q) => ({ q, demoPack: packOf.get(q.id) ?? null }))
      .filter(({ q, demoPack }) => q.demoPack !== demoPack || q.isDemo !== Boolean(demoPack));
    console.log(`${changes.length} questions change their sample; category "${category?.name}" becomes "${CATEGORY.name}"`);

    if (problems.length) {
      console.log(`STOPPED, nothing changed: ${problems.join("; ")}`);
      process.exitCode = 1;
      return;
    }
    if (!process.argv.includes("--apply")) {
      console.log("Check passed. Nothing changed yet.");
      return;
    }
    await prisma.$transaction([
      ...changes.map(({ q, demoPack }) =>
        prisma.question.update({
          where: { id: q.id },
          data: { isDemo: Boolean(demoPack), demoPack, updatedAt: q.updatedAt },
          select: { id: true },
        }),
      ),
      prisma.category.update({ where: { id: category.id }, data: { name: CATEGORY.name } }),
    ]);
    console.log("DONE: SAMPLES SET, CATEGORY RENAMED");
  } finally {
    await prisma.$disconnect();
  }
})().catch((error) => {
  console.error("FAILED, nothing changed:", error.message);
  process.exitCode = 1;
});
