-- A subject « en autonomie » (#584): offered to every talent at a running
-- event that offers activities. No backfill: no subject is one until an admin
-- says so with write_workshop.
ALTER TABLE "Workshop_Activity" ADD COLUMN "selfGuided" BOOLEAN NOT NULL DEFAULT false;
