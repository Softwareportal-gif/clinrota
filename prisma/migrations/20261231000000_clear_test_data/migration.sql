-- One-time wipe of all test data before the first live demo.
-- Runs exactly once per database (Prisma records applied migrations).
-- Keeps: super admin accounts (moved to the hidden "Praxxt staff" group),
-- Praxxt Anatomy learners and their subscriptions/payments, the standard
-- evaluation criteria, and the three built-in non-school groups.
-- Deletes everything else: schools, programmes, coordinators, students,
-- supervisors, agency accounts, placements, logs, evaluations, letters,
-- invoices, messages, notifications and the audit log.
-- If there is no super admin it does nothing, so nobody is locked out.
DO $$
DECLARE
  tables text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE role = 'SUPER_ADMIN') THEN
    RAISE NOTICE 'No super admin account: test data left in place.';
    RETURN;
  END IF;

  INSERT INTO "Institution" ("id", "name", "createdAt", "updatedAt")
  VALUES ('praxxt-staff', 'Praxxt staff', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  ON CONFLICT ("id") DO NOTHING;

  UPDATE "User" SET "institutionId" = 'praxxt-staff' WHERE role = 'SUPER_ADMIN';

  SELECT string_agg(format('%I', tablename), ', ')
    INTO tables
    FROM pg_tables
   WHERE schemaname = 'public'
     AND tablename NOT IN ('_prisma_migrations', 'User', 'Institution', 'DisciplineTemplate',
                           'Account', 'AnatomySubscription', 'AnatomyPayment');
  IF tables IS NOT NULL THEN
    EXECUTE 'TRUNCATE ' || tables;
  END IF;

  DELETE FROM "User" WHERE role::text NOT IN ('SUPER_ADMIN', 'LEARNER');
  DELETE FROM "DisciplineTemplate" WHERE "institutionId" IS NOT NULL;
  DELETE FROM "Institution" WHERE "id" NOT IN ('praxxt-staff', 'anatomy-learners', 'regulatory-agencies');
END $$;
