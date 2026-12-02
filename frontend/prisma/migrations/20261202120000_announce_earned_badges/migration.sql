-- AlterTable
-- When a talent's duck told them of a badge they earned (#556), null while
-- that is still owed.
--
-- No backfill, on purpose: every award that exists the day this ships is owed
-- its announcement. A talent who holds badges learns of all of them at their
-- next visit, in one scene (decided on 02/12/2026). Marking them seen here
-- would hide from every talent the badges they earned before anything could
-- tell them so.
ALTER TABLE "Badge_Award" ADD COLUMN "seenAt" TIMESTAMP(3);
