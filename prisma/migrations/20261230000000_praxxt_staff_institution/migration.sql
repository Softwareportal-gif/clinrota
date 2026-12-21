-- Where Praxxt's own staff (super admins) belong, so they don't depend on
-- any school existing. Not a school: the Praxxt portal leaves it out.
INSERT INTO "Institution" ("id", "name", "createdAt", "updatedAt")
VALUES ('praxxt-staff', 'Praxxt staff', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
