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

-- EpiDuck's default line for the moment he announces several badges at once
-- (#556), readable id as in 20261122075435_add_mascot. It says nothing of
-- when they were earned: on the day this ships it is said of badges a talent
-- may have held for months. One badge alone needs no line here: he says that
-- badge's own, or its condition.
INSERT INTO "Mascot_Line" ("id", "momentKey", "text", "updatedAt")
VALUES
  ('mln_several_badges_epidex', 'severalBadgesEarned', '{nombre} nouveaux badges pour ton Epidex, {prenom} !', CURRENT_TIMESTAMP);
