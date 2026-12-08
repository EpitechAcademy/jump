/**
 * A badge on the run of days is announced by the page of the visit that earns
 * it (#556), not a visit later.
 *
 * The day's first visit is counted by `hooks.server.ts` (`recordSignInDay`),
 * and that write may award the badge. The page the same request renders is
 * the one whose duck announces it, so the hook has to finish the award before
 * the page loads. Left to finish on its own, the award raced the load and lost
 * it. Only a request driven through the real `handle` can show which one
 * wins, so the suite reads what is owed from inside `resolve`, where a page's
 * `load` runs.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { parseDate } from '@internationalized/date';
import { ORIGIN } from '$app/env/private';
import { prisma } from '#lib/server/db.ts';
import { dateKeyToDbDate } from '#lib/domain/eventPresence.ts';
import { toDateKey } from '#lib/domain/planningTime.ts';
import type { Celebration } from '#lib/domain/celebrations.ts';
import { loadPendingCelebrations } from '#lib/server/talent/celebrations.ts';
import { handle } from '../../../../hooks.server';
import { assertTestDatabase } from './testDatabase';
import { cookieJar, sessionCookie } from './authHttp';

const stamp = Date.now();
/** A talent with no enrolment has no campus, and counts in Paris. */
const TZ = 'Europe/Paris';

describe('the badge a first visit of the day earns (integration)', () => {
  const badgeKey = `first-visit-run-${stamp}`;
  let userId = '';
  let talentId = '';

  beforeAll(async () => {
    assertTestDatabase();
    const yesterday = parseDate(toDateKey(new Date(), TZ))
      .subtract({ days: 1 })
      .toString();
    // Four days in a row up to yesterday: today's first visit makes five.
    const user = await prisma.bauth_user.create({
      data: {
        email: `first-visit.${stamp}@example.invalid`,
        emailVerified: true,
        role: 'student',
        talent: {
          create: {
            prenom: 'Lina',
            nom: `Visite ${stamp}`,
            // A collégienne walks no onboarding ladder: the app is open.
            niveau: '4eme',
            welcomeSeenAt: new Date(),
            charterAcceptedAt: new Date(),
            streakDays: 4,
            streakLastDay: dateKeyToDbDate(yesterday),
          },
        },
      },
      select: { id: true, talent: { select: { id: true } } },
    });
    userId = user.id;
    talentId = user.talent!.id;
    await prisma.badge_Definition.create({
      data: {
        key: badgeKey,
        label: `Cinq jours ${stamp}`,
        condition: 'Venir 5 jours d’affilée',
        groupKey: 'succes',
        art: '<circle cx="40" cy="40" r="36" fill="#013afb"></circle>',
        counterKey: 'signInStreak',
        threshold: 5,
      },
    });
  });

  afterAll(async () => {
    try {
      await prisma.talent.deleteMany({ where: { id: talentId } });
      await prisma.bauth_user.deleteMany({ where: { id: userId } });
      await prisma.badge_Definition.deleteMany({ where: { key: badgeKey } });
    } catch {
      // ignore: the test database is disposable
    }
  });

  it('owes the badge to the page of the visit that earns it', async () => {
    const cookie = await sessionCookie(userId);
    const url = new URL(`${ORIGIN}/`);
    const event = {
      request: new Request(url, { headers: { cookie } }),
      url,
      cookies: cookieJar(cookie).cookies,
      locals: {},
      route: { id: '/(talent)' },
      params: {},
    } as unknown as RequestEvent;

    // What the home's `load` finds owed, read where it runs.
    let owed: Celebration[] | null = null;
    const response = await handle({
      event,
      resolve: async (loaded) => {
        owed = await loadPendingCelebrations(
          loaded.locals.talent!,
          loaded.cookies,
          loaded.locals.talentTimezone ?? TZ,
        );
        return new Response('ok');
      },
    });

    expect(response.status).toBe(200);
    // Another suite's badge on the run of days may come with it.
    expect(owed).toEqual([
      expect.objectContaining({
        kind: 'badges',
        ack: { badges: expect.arrayContaining([badgeKey]) },
      }),
    ]);
  });
});
