import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { prisma } from '#lib/server/db.ts';
import { grantXp } from '#lib/server/services/xpService.ts';
import {
  loadPendingCelebrations,
  markCelebrationsPlayed,
} from '#lib/server/talent/celebrations.ts';
import { ackOf } from '#lib/domain/celebrations.ts';
import { toDateKey } from '#lib/domain/planningTime.ts';
import { loadBadgeCollection } from '#lib/server/talent/badgeCollection.ts';
import { callAs } from '#lib/testing/kitRemote.ts';
import { assertTestDatabase } from './testDatabase';

vi.mock('$app/server', () => import('#lib/testing/kitRemote.ts'));

/**
 * The level scene the duck plays (#540), held to its two promises: a level is
 * celebrated once, whatever moves the XP afterwards, and an admin looking
 * through the talent's session marks nothing played, so the talent still gets
 * it on their own next visit.
 */
describe('the level celebration (integration)', () => {
  const stamp = Date.now();
  const talentIds: string[] = [];
  const publicationIds: string[] = [];
  /** A load with no arrival cookie: only the ledger decides. */
  const noCookies = {
    get: () => undefined,
    delete: () => {},
  } as unknown as Cookies;

  beforeAll(() => assertTestDatabase());

  afterAll(async () => {
    try {
      await prisma.minigameAttempt.deleteMany({
        where: { talentId: { in: talentIds } },
      });
      await prisma.minigamePublication.deleteMany({
        where: { id: { in: publicationIds } },
      });
      await prisma.talent.deleteMany({ where: { id: { in: talentIds } } });
    } catch {
      // ignore: the test database is disposable
    }
  });

  /** A talent just short of Maker, their level celebrated where it stands. */
  async function nearlyMaker() {
    const talent = await prisma.talent.create({
      data: {
        prenom: 'Lina',
        nom: `Niveau ${stamp}-${talentIds.length}`,
        niveau: '4eme',
        welcomeSeenAt: new Date(),
        charterAcceptedAt: new Date(),
      },
    });
    talentIds.push(talent.id);
    await give(talent.id, 2400);
    await prisma.talent.update({
      where: { id: talent.id },
      data: { levelCelebratedXp: 2400 },
    });
    return talent.id;
  }

  const give = (talentId: string, amount: number) =>
    prisma.$transaction((tx) =>
      grantXp(tx, {
        talentId,
        source: 'admin_adjustment',
        sourceId: null,
        amount,
      }),
    );
  const row = (id: string) =>
    prisma.talent.findUniqueOrThrow({ where: { id } });
  const pending = async (id: string) =>
    loadPendingCelebrations(await row(id), noCookies, 'Europe/Paris');

  it('celebrates a level reached once, and never again', async () => {
    const id = await nearlyMaker();
    expect(await pending(id)).toEqual([]);

    await give(id, 200);
    const owed = await pending(id);
    // An admin's grant has no celebration of its own: the level is revealed
    // alone, with no amount and no bar.
    expect(owed).toEqual([
      {
        kind: 'level',
        level: 'Maker',
        tone: 'together',
        key: 'level:Maker',
        ack: { levelUpTo: 2600 },
      },
    ]);

    await markCelebrationsPlayed(id, ackOf(owed));
    expect(await pending(id)).toEqual([]);

    // XP taken back and earned again: Maker was already celebrated.
    await give(id, -300);
    await give(id, 300);
    expect(await pending(id)).toEqual([]);
  });

  it('never lowers the mark for a stale tab acknowledging less', async () => {
    const id = await nearlyMaker();
    await give(id, 200);
    await markCelebrationsPlayed(id, { levelUpTo: 2600 });
    await markCelebrationsPlayed(id, { levelUpTo: 100 });
    expect((await row(id)).levelCelebratedXp).toBe(2600);
  });

  it('marks nothing played when an admin looks through the session', async () => {
    const { ackCelebrations } =
      await import('#lib/components/mascot/celebrations.remote.ts');
    const id = await nearlyMaker();
    await give(id, 200);
    const owed = await pending(id);
    const talent = (await row(id)) as unknown as App.Locals['talent'];

    callAs({ talent, session: { impersonatedBy: 'admin-1' } as never });
    await ackCelebrations(ackOf(owed));
    expect((await row(id)).levelCelebratedXp).toBe(2400);
    expect(await pending(id)).not.toEqual([]);

    callAs({ talent });
    await ackCelebrations(ackOf(owed));
    expect((await row(id)).levelCelebratedXp).toBe(2600);
  });
  /** A challenge the talent finished at `finishedAt`, its XP granted. */
  async function won(
    talentId: string,
    finishedAt: Date,
    { xp, rankXp }: { xp: number; rankXp?: number },
  ) {
    const publication = await prisma.minigamePublication.create({
      data: {
        game: 'board',
        gameName: 'Board',
        level: 1,
        scoringType: 'score',
      },
    });
    publicationIds.push(publication.id);
    await prisma.minigameAttempt.create({
      data: {
        talentId,
        publicationId: publication.id,
        status: 'done',
        valid: true,
        score: 10,
        jti: randomUUID(),
        finishedAt,
        xpAwarded: xp,
        rankXpAwarded: rankXp ?? null,
      },
    });
    await give(talentId, xp + (rankXp ?? 0));
    return publication.id;
  }

  it('never celebrates the win of a challenge that is no longer the day’s', async () => {
    const id = await nearlyMaker();
    await won(id, new Date(Date.now() - 3 * 24 * 3600_000), { xp: 50 });
    // The next day's challenge is out, and this talent has not played it.
    const today = await prisma.minigamePublication.create({
      data: {
        game: 'board',
        gameName: 'Board',
        level: 1,
        scoringType: 'score',
      },
    });
    publicationIds.push(today.id);
    expect(await pending(id)).toEqual([]);
  });

  it('plays a challenge before its rank bonus, and marks only what it showed', async () => {
    const id = await nearlyMaker();
    const shown = await won(id, new Date(Date.now() - 60_000), {
      xp: 50,
      rankXp: 100,
    });
    const owed = await pending(id);
    // Granted in that order, so counted back from the total in that order:
    // the rank bonus is the amount that crosses into Maker, and it carries
    // the level's mark.
    expect(owed).toEqual([
      expect.objectContaining({
        moment: 'dailyGameXp',
        reached: null,
        ack: { daily: shown },
      }),
      expect.objectContaining({
        moment: 'rankXp',
        reached: { level: 'Maker', tone: 'together' },
        ack: { rank: shown, levelUpTo: 2550 },
      }),
    ]);

    // Another challenge finished while the stage played: what was on screen
    // is marked, not everything, so the later win is still owed.
    const later = await won(id, new Date(), { xp: 50 });
    await markCelebrationsPlayed(id, ackOf(owed));
    expect(await pending(id)).toEqual([
      expect.objectContaining({
        moment: 'dailyGameXp',
        ack: { daily: later },
      }),
    ]);
  });
});

/**
 * A badge earned is announced once (#556): owed from the moment it is awarded,
 * whatever its counter, with what the duck says of it in the collection and
 * the count that collection shows, and marked for the badges a page showed
 * and no other. An admin looking through the session marks nothing.
 */
describe('the announcement of an earned badge (integration)', () => {
  const stamp = Date.now();
  const TZ = 'Europe/Paris';
  const talentIds: string[] = [];
  const badgeKeys: string[] = [];
  const DISC =
    '<circle cx="40" cy="40" r="36" fill="#013afb" stroke="#ffffff" stroke-width="5"></circle>';
  const noCookies = {
    get: () => undefined,
    delete: () => {},
  } as unknown as Cookies;
  const awardedAt = new Date('2026-11-20T10:00:00Z');

  beforeAll(() => assertTestDatabase());

  afterAll(async () => {
    try {
      await prisma.talent.deleteMany({ where: { id: { in: talentIds } } });
      await prisma.badge_Definition.deleteMany({
        where: { key: { in: badgeKeys } },
      });
    } catch {
      // ignore: the test database is disposable
    }
  });

  async function talent(): Promise<string> {
    const created = await prisma.talent.create({
      data: {
        prenom: 'Lina',
        nom: `Badge ${stamp}-${talentIds.length}`,
        niveau: '4eme',
        welcomeSeenAt: new Date(),
        charterAcceptedAt: new Date(),
      },
    });
    talentIds.push(created.id);
    return created.id;
  }

  /** A badge, with one line for each state when `spoken`. */
  async function badge(
    name: string,
    options: { counterKey?: string; archived?: boolean; spoken?: boolean } = {},
  ): Promise<string> {
    const key = `cel-${name}-${stamp}`;
    badgeKeys.push(key);
    await prisma.badge_Definition.create({
      data: {
        key,
        label: `${name} ${stamp}`,
        condition: `Condition de ${name}`,
        groupKey: 'succes',
        art: DISC,
        counterKey: options.counterKey ?? 'finishedActivities',
        threshold: 1,
        archivedAt: options.archived ? new Date() : null,
        // In the order they are written: the collection's order.
        createdAt: new Date(stamp + badgeKeys.length * 1000),
        lines: options.spoken
          ? {
              create: [
                { momentKey: 'badgeEarned', text: `Bravo pour ${name} !` },
                { momentKey: 'badgeToEarn', text: `Va chercher ${name}.` },
              ],
            }
          : undefined,
      },
    });
    return key;
  }

  const award = (talentId: string, badgeKey: string) =>
    prisma.badge_Award.create({ data: { talentId, badgeKey, awardedAt } });
  const pending = async (id: string) =>
    loadPendingCelebrations(
      await prisma.talent.findUniqueOrThrow({ where: { id } }),
      noCookies,
      TZ,
    );
  /** The count « Mon Epidex » shows this talent. */
  const epidexCount = async (id: string) => {
    const { earned, badges } = await loadBadgeCollection(
      id,
      toDateKey(new Date(), TZ),
      TZ,
    );
    return { earned, total: badges.length };
  };
  const seen = async (talentId: string, badgeKey: string) =>
    (
      await prisma.badge_Award.findUniqueOrThrow({
        where: { talentId_badgeKey: { talentId, badgeKey } },
      })
    ).seenAt;

  it('owes an earned badge its scene once, with what the duck says of it earned', async () => {
    const id = await talent();
    const key = await badge('solo', { spoken: true });
    expect(await pending(id)).toEqual([]);

    await award(id, key);
    const owed = await pending(id);
    expect(owed).toEqual([
      {
        kind: 'badges',
        badges: [
          {
            key,
            label: `solo ${stamp}`,
            condition: 'Condition de solo',
            art: DISC,
            earnedOn: 'novembre 2026',
            lines: ['Bravo pour solo !'],
          },
        ],
        collection: await epidexCount(id),
        key: `badges:${key}`,
        ack: { badges: [key] },
      },
    ]);

    await markCelebrationsPlayed(id, ackOf(owed));
    expect(await pending(id)).toEqual([]);

    // A stale tab acknowledging it again: the day it was first told stands.
    const told = await seen(id, key);
    await markCelebrationsPlayed(id, ackOf(owed));
    expect(await seen(id, key)).toEqual(told);
  });

  it('announces several badges in one scene, whatever earned them, an archived one its holder keeps among them', async () => {
    const id = await talent();
    const first = await badge('premier');
    const kept = await badge('garde', { archived: true });
    // Coming back is announced like the rest, and so is a badge on a counter
    // the code no longer holds: an award is a fact whatever counted it.
    const streak = await badge('serie', { counterKey: 'signInStreak' });
    const retired = await badge('retire', { counterKey: 'compteur-retire' });
    const keys = [first, kept, streak, retired];
    for (const key of keys) await award(id, key);

    const owed = await pending(id);
    const collection = await epidexCount(id);
    expect(collection.earned).toBe(4);
    expect(owed).toEqual([
      expect.objectContaining({
        kind: 'badges',
        badges: [
          expect.objectContaining({ key: first, lines: [] }),
          ...[kept, streak, retired].map((key) =>
            expect.objectContaining({ key }),
          ),
        ],
        collection,
        ack: { badges: keys },
      }),
    ]);

    await markCelebrationsPlayed(id, ackOf(owed));
    expect(await pending(id)).toEqual([]);
  });

  it('marks the badges a page showed, and owes the one awarded meanwhile', async () => {
    const id = await talent();
    const shown = await badge('montre');
    const later = await badge('ensuite');
    await award(id, shown);
    const owed = await pending(id);

    // Awarded while the scene played: the page never drew it.
    await award(id, later);
    await markCelebrationsPlayed(id, ackOf(owed));

    expect(await pending(id)).toEqual([
      expect.objectContaining({ ack: { badges: [later] } }),
    ]);
    // Nor does it mark another talent's award of the badge it showed.
    const other = await talent();
    await award(other, shown);
    await markCelebrationsPlayed(id, ackOf(owed));
    expect(await seen(other, shown)).toBeNull();
  });

  it('marks no badge told when an admin looks through the session', async () => {
    const { ackCelebrations } =
      await import('#lib/components/mascot/celebrations.remote.ts');
    const id = await talent();
    const key = await badge('apercu');
    await award(id, key);
    const owed = await pending(id);
    const who = (await prisma.talent.findUniqueOrThrow({
      where: { id },
    })) as unknown as App.Locals['talent'];

    callAs({ talent: who, session: { impersonatedBy: 'admin-1' } as never });
    await ackCelebrations(ackOf(owed));
    expect(await seen(id, key)).toBeNull();
    expect(await pending(id)).toEqual(owed);

    callAs({ talent: who });
    await ackCelebrations(ackOf(owed));
    expect(await seen(id, key)).not.toBeNull();
  });
});
