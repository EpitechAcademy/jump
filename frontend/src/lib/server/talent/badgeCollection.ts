import type { Prisma } from '@prisma/client';
import { prisma } from '#lib/server/db.ts';
import type { DateKey } from '#lib/domain/planningTime.ts';
import {
  BADGE_ANNOUNCEMENT_MAX,
  badgeEarnedMonth,
  badgeGroupRank,
  type BadgeCollection,
  type CollectedBadge,
  type OwedBadges,
} from '#lib/domain/badges.ts';
import { liveMascotLineWhere } from '#lib/server/services/mascotService.ts';

/**
 * What a badge row carries for one talent: what draws it, what the duck may
 * say of it on `today`, and the day this talent earned it, if they did.
 */
function collectedBadgeSelect(talentId: string, today: DateKey) {
  return {
    key: true,
    label: true,
    condition: true,
    groupKey: true,
    art: true,
    awards: { where: { talentId }, select: { awardedAt: true } },
    lines: {
      where: liveMascotLineWhere(today),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { momentKey: true, text: true },
    },
  } satisfies Prisma.Badge_DefinitionSelect;
}

type CollectedBadgeRow = Prisma.Badge_DefinitionGetPayload<{
  select: ReturnType<typeof collectedBadgeSelect>;
}>;

/**
 * A badge as a talent's screen shows it, in the state it is in for them, with
 * the duck's lines for that state and no other: the one place a row becomes
 * what the collection and the duck read.
 */
function collectedBadgeOf(
  row: CollectedBadgeRow,
  timeZone: string,
): CollectedBadge {
  const award = row.awards[0];
  const moment = award ? 'badgeEarned' : 'badgeToEarn';
  return {
    key: row.key,
    label: row.label,
    condition: row.condition,
    art: row.art,
    earnedOn: award ? badgeEarnedMonth(award.awardedAt, timeZone) : null,
    lines: row.lines
      .filter((line) => line.momentKey === moment)
      .map((line) => line.text),
  };
}

/**
 * The collection's order: by group, then as the query ordered them, which is
 * the order the PO created them in.
 */
function inCollectionOrder<Row extends { groupKey: string }>(
  rows: Row[],
): Row[] {
  return rows.sort(
    (a, b) => badgeGroupRank(a.groupKey) - badgeGroupRank(b.groupKey),
  );
}

/** A talent's collection: every live badge, and the archived ones they hold. */
function inCollectionWhere(talentId: string) {
  return {
    OR: [{ archivedAt: null }, { awards: { some: { talentId } } }],
  } satisfies Prisma.Badge_DefinitionWhereInput;
}

/**
 * A talent's Epidex on Mon parcours (#551): every live badge, earned or still
 * to earn, and the archived ones this talent earned, which stay theirs with
 * their day (an archived badge nobody gave them is gone from their
 * collection: nobody can earn it any more). In the collection's order, by
 * group, then in the order the PO created them.
 *
 * Each badge comes with the duck's lines for the state it is in for this
 * talent (`badgeEarned` or `badgeToEarn`), live on `today`, so a click is
 * answered without a request: the header's voice never carries them
 * (`loadMascotVoice`), since only this page says them.
 *
 * Empty for a Jump where the PO has written no badge yet, which the page
 * shows as nothing at all rather than « 0 / 0 ».
 */
export async function loadBadgeCollection(
  talentId: string,
  today: DateKey,
  timeZone: string,
): Promise<BadgeCollection> {
  const rows = await prisma.badge_Definition.findMany({
    where: inCollectionWhere(talentId),
    orderBy: [{ createdAt: 'asc' }, { key: 'asc' }],
    select: collectedBadgeSelect(talentId, today),
  });

  const badges = inCollectionOrder(rows).map((row) =>
    collectedBadgeOf(row, timeZone),
  );
  return {
    badges,
    earned: badges.filter((badge) => badge.earnedOn !== null).length,
  };
}

/**
 * The badges this talent earned and has not been told of (#556), in the
 * collection's order, each as the collection draws it, with the lines the
 * duck may say of it today. An archived badge is among them: it stays with
 * its holders, so it is still theirs to be told of.
 *
 * With them, how full the collection is now that they are in it, the count
 * « Mon Epidex » shows: their announcement counts up to it. Null when nothing
 * is owed, the common case, which then costs one query.
 *
 * Read by the pages that announce a badge (`loadPendingCelebrations`), so the
 * lines travel with the badges owed and no other: the voice every page
 * carries still never grows with the catalogue (`loadMascotVoice`).
 */
export async function loadOwedBadges(
  talentId: string,
  today: DateKey,
  timeZone: string,
): Promise<OwedBadges | null> {
  const rows = await prisma.badge_Definition.findMany({
    where: { awards: { some: { talentId, seenAt: null } } },
    orderBy: [{ createdAt: 'asc' }, { key: 'asc' }],
    take: BADGE_ANNOUNCEMENT_MAX,
    select: collectedBadgeSelect(talentId, today),
  });
  if (rows.length === 0) return null;
  const [earned, total] = await Promise.all([
    prisma.badge_Award.count({ where: { talentId } }),
    prisma.badge_Definition.count({ where: inCollectionWhere(talentId) }),
  ]);
  return {
    badges: inCollectionOrder(rows).map((row) =>
      collectedBadgeOf(row, timeZone),
    ),
    collection: { earned, total },
  };
}
