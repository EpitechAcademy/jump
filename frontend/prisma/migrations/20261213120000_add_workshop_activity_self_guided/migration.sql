-- A subject « en autonomie » (#584), as the column's comment in schema.prisma
-- says. No backfill: no subject is one until an admin says so with
-- write_workshop.
ALTER TABLE "Workshop_Activity" ADD COLUMN "selfGuided" BOOLEAN NOT NULL DEFAULT false;
