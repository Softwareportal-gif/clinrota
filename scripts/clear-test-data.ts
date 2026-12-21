// Clears every school, account and record made while testing Praxxt, so the
// site can start clean (for example before a live demo).
//
// Kept:
//   - super admin accounts (moved to the hidden "Praxxt staff" group so they
//     don't depend on any school)
//   - Praxxt's standard evaluation criteria (Lasater, Mini-CEX, ...)
//   - Praxxt Anatomy learners, their subscriptions and payments, unless
//     --include-learners is given
//   - licensing council (agency) accounts, only if --keep-agencies is given
// Everything else is deleted: schools, programmes, coordinators, students,
// supervisors, sites, rotations, logs, evaluations, letters, invoices,
// messages, notifications, audit history and sign-in sessions.
//
// Usage (PowerShell), with the database address in DATABASE_URL:
//   npx tsx scripts/clear-test-data.ts            -> dry run: counts only
//   npx tsx scripts/clear-test-data.ts --delete   -> deletes, in one transaction
//
// Uploaded files (documents, logos) stay in storage but nothing points to them.

import { Client } from "pg";

const args = new Set(process.argv.slice(2));
const DELETE = args.has("--delete");
const KEEP_LEARNERS = !args.has("--include-learners");
const KEEP_AGENCIES = args.has("--keep-agencies");

const STAFF = "praxxt-staff";
const KEPT_INSTITUTIONS = [STAFF, "anatomy-learners", "regulatory-agencies"];
const KEPT_ROLES = ["SUPER_ADMIN", ...(KEEP_LEARNERS ? ["LEARNER"] : []), ...(KEEP_AGENCIES ? ["AGENCY"] : [])];
// Tables whose rows are filtered rather than emptied; every other table is emptied.
const FILTERED = new Set(["User", "Institution", "DisciplineTemplate", "Account"]);
if (KEEP_LEARNERS) ["AnatomySubscription", "AnatomyPayment"].forEach((t) => FILTERED.add(t));
if (KEEP_AGENCIES) FILTERED.add("AgencyProfile");

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL to the database address first.");
  const db = new Client({ connectionString: url });
  await db.connect();
  const host = new URL(url).hostname;

  const tables: string[] = (
    await db.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename`
    )
  ).rows.map((r) => r.tablename);
  const emptied = tables.filter((t) => !FILTERED.has(t));

  const count = async (sql: string, params: unknown[] = []) => Number((await db.query(sql, params)).rows[0].n);
  const keptUsers = (await db.query(`SELECT email, role FROM "User" WHERE role::text = ANY($1) ORDER BY role, email`, [KEPT_ROLES])).rows;
  const superAdmins = keptUsers.filter((u) => u.role === "SUPER_ADMIN");
  if (superAdmins.length === 0) throw new Error("No super admin account found; refusing, or nobody could sign in afterwards.");

  console.log(`Database: ${host}`);
  console.log(DELETE ? "MODE: DELETE\n" : "MODE: dry run (nothing is changed; add --delete to clear)\n");

  console.log("Kept accounts:");
  for (const role of KEPT_ROLES) {
    const list = keptUsers.filter((u) => u.role === role);
    if (role === "SUPER_ADMIN") list.forEach((u) => console.log(`  super admin  ${u.email}`));
    else console.log(`  ${role.toLowerCase()}: ${list.length}`);
  }

  const goneUsers = (
    await db.query(`SELECT role::text, count(*)::int n FROM "User" WHERE NOT (role::text = ANY($1)) GROUP BY role ORDER BY role`, [KEPT_ROLES])
  ).rows;
  console.log("\nDeleted accounts:");
  if (goneUsers.length === 0) console.log("  none");
  goneUsers.forEach((r) => console.log(`  ${r.role.toLowerCase()}: ${r.n}`));

  const goneSchools = (await db.query(`SELECT name FROM "Institution" WHERE NOT (id = ANY($1)) ORDER BY name`, [KEPT_INSTITUTIONS])).rows;
  console.log(`\nDeleted schools (${goneSchools.length}):`);
  goneSchools.forEach((s) => console.log(`  ${s.name}`));

  const uploaded = await count(`SELECT count(*) n FROM "DisciplineTemplate" WHERE "institutionId" IS NOT NULL`);
  console.log(`\nDeleted uploaded evaluation criteria: ${uploaded}`);

  console.log("\nEmptied tables:");
  for (const t of emptied) {
    const n = await count(`SELECT count(*) n FROM ${q(t)}`);
    if (n > 0) console.log(`  ${t}: ${n}`);
  }

  if (!DELETE) {
    await db.end();
    console.log("\nDry run only. Nothing was changed.");
    return;
  }

  await db.query("BEGIN");
  try {
    await db.query(
      `INSERT INTO "Institution" (id, name, "createdAt", "updatedAt") VALUES ($1, 'Praxxt staff', now(), now()) ON CONFLICT (id) DO NOTHING`,
      [STAFF]
    );
    await db.query(`UPDATE "User" SET "institutionId" = $1 WHERE role = 'SUPER_ADMIN'`, [STAFF]);
    // No CASCADE: if any kept table still pointed at one of these, Postgres
    // refuses and the whole transaction rolls back.
    if (emptied.length > 0) await db.query(`TRUNCATE ${emptied.map(q).join(", ")}`);
    await db.query(`DELETE FROM "User" WHERE NOT (role::text = ANY($1))`, [KEPT_ROLES]);
    await db.query(`DELETE FROM "DisciplineTemplate" WHERE "institutionId" IS NOT NULL`);
    await db.query(`DELETE FROM "Institution" WHERE NOT (id = ANY($1))`, [KEPT_INSTITUTIONS]);
    await db.query("COMMIT");
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  }

  const left = await count(`SELECT count(*) n FROM "User"`);
  const schools = await count(`SELECT count(*) n FROM "Institution" WHERE NOT (id = ANY($1))`, [KEPT_INSTITUTIONS]);
  console.log(`\nDone. Accounts left: ${left}. Schools left: ${schools}. Everyone else has been signed out.`);
  await db.end();
}

main().catch((err) => {
  console.error(`\nStopped, nothing changed: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
