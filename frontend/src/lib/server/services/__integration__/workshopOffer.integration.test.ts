import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '#lib/server/db.ts';
import { fromWallClock } from '#lib/domain/planningTime.ts';
import {
  enterWorkshop,
  listTalentWorkshops,
  resolveWorkshopEntry,
} from '#lib/server/services/workshopService.ts';
import { assertTestDatabase } from './testDatabase';

/**
 * Which activities a talent is offered, read through BOTH doors at a pinned
 * instant: the dashboard that shows them, and the entry that lets a talent in.
 *
 * They share one rule on purpose, and this is where that is held: an activity
 * the page hides but the entry still opens is one hand-made POST away from a
 * camp's subject being started a week early.
 */
describe('which activities a talent is offered (integration)', () => {
  const stamp = Date.now();
  /** Wednesday 28 October 2026, 11:00 in Paris. */
  const NOW = new Date('2026-10-28T10:00:00Z');
  const sfDay = (key: string) => new Date(`${key}T00:00:00Z`);

  let talentId = '';
  const campusIds: string[] = [];
  let instanceId = '';
  const activityIds = new Map<string, string>();

  const slug = (name: string) => `offer-${name}-${stamp}`;

  async function campus(timezone: string) {
    const row = await prisma.campus.create({
      data: { name: `Test Offer ${timezone} ${stamp}`, timezone },
    });
    campusIds.push(row.id);
    return row.id;
  }

  async function event(
    campusId: string,
    titre: string,
    date: Date,
    offers: string[],
    {
      endDate = null,
      activated = true,
    }: { endDate?: Date | null; activated?: boolean } = {},
  ) {
    const row = await prisma.event.create({
      data: {
        titre: `${titre} ${stamp}`,
        campusId,
        date,
        endDate,
        devActivatedAt: activated ? date : null,
        modules: { create: { moduleKey: 'inscrits' } },
      },
    });
    for (const [position, name] of offers.entries()) {
      await prisma.eventConfig_Workshop.create({
        data: {
          eventId: row.id,
          activityId: activityIds.get(name)!,
          position,
        },
      });
    }
    await prisma.participation.create({
      data: { talentId, eventId: row.id, campusId },
    });
    return row.id;
  }

  beforeAll(async () => {
    assertTestDatabase();
    instanceId = (
      await prisma.workshop_Instance.create({
        data: {
          slug: `offer-host-${stamp}`,
          baseUrl: 'https://offer.ctfd.invalid',
        },
      })
    ).id;
    for (const name of [
      'tomorrow',
      'today',
      'stage',
      'past',
      'started',
      'reunion',
      'hidden',
    ]) {
      const row = await prisma.workshop_Activity.create({
        data: { slug: slug(name), instanceId, label: `Atelier ${name}` },
      });
      activityIds.set(name, row.id);
    }
    talentId = (
      await prisma.talent.create({ data: { prenom: 'Lou', nom: 'Offre' } })
    ).id;

    const paris = await campus('Europe/Paris');
    const reunion = await campus('Indian/Reunion');

    await event(paris, 'Demain', sfDay('2026-10-29'), ['tomorrow']);
    await event(paris, 'Aujourd’hui', sfDay('2026-10-28'), ['today']);
    // Started yesterday, ends Friday: every day of it is « today ».
    await event(paris, 'Stage', sfDay('2026-10-27'), ['stage'], {
      endDate: fromWallClock('2026-10-30', '23:59', 'Europe/Paris'),
    });
    // The same subject as today's, a month ago: today's must win.
    await event(paris, 'Il y a un mois', sfDay('2026-09-30'), [
      'past',
      'today',
    ]);
    // Only a future event offers it, but the talent has already walked it.
    const future = await event(paris, 'Décembre', sfDay('2026-12-02'), [
      'started',
    ]);
    await prisma.workshop_Participation.create({
      data: {
        talentId,
        activityId: activityIds.get('started')!,
        eventId: future,
        campusId: paris,
      },
    });
    await event(reunion, 'Saint-Denis', sfDay('2026-10-28'), ['reunion']);
    // Running today, but no admin activated it (#516).
    await event(paris, 'Caché', sfDay('2026-10-28'), ['hidden'], {
      activated: false,
    });
  });

  afterAll(async () => {
    try {
      await prisma.talent.deleteMany({ where: { id: talentId } });
      await prisma.event.deleteMany({ where: { campusId: { in: campusIds } } });
      await prisma.workshop_Activity.deleteMany({
        where: { id: { in: [...activityIds.values()] } },
      });
      await prisma.workshop_Instance.deleteMany({ where: { id: instanceId } });
      await prisma.campus.deleteMany({ where: { id: { in: campusIds } } });
    } catch {
      // ignore: the test database is disposable
    }
  });

  it('shows nothing of an event that starts tomorrow, and refuses its entry', async () => {
    const { today, activities } = await listTalentWorkshops(talentId, NOW);
    const shown = [...today, ...activities].map((a) => a.slug);
    expect(shown).not.toContain(slug('tomorrow'));
    expect(await resolveWorkshopEntry(talentId, slug('tomorrow'), NOW)).toBe(
      null,
    );
  });

  it('shows nothing of an event no admin activated, and refuses its entry', async () => {
    const { today, activities } = await listTalentWorkshops(talentId, NOW);
    const shown = [...today, ...activities].map((a) => a.slug);
    expect(shown).not.toContain(slug('hidden'));
    expect(await resolveWorkshopEntry(talentId, slug('hidden'), NOW)).toBe(
      null,
    );
  });

  it('puts every event running today in the hero, multi-day ones included', async () => {
    const { today } = await listTalentWorkshops(talentId, NOW);
    expect(today.map((a) => a.slug).sort()).toEqual(
      [slug('reunion'), slug('stage'), slug('today')].sort(),
    );
  });

  it('resolves a subject offered today and a month ago to today’s event', async () => {
    const { today, activities } = await listTalentWorkshops(talentId, NOW);
    expect(activities.map((a) => a.slug)).not.toContain(slug('today'));
    const entry = await resolveWorkshopEntry(talentId, slug('today'), NOW);
    const todaysEvent = await prisma.event.findFirstOrThrow({
      where: { titre: `Aujourd’hui ${stamp}` },
      select: { id: true },
    });
    expect(entry?.eventId).toBe(todaysEvent.id);
  });

  it('keeps past events below the hero, newest first, and what was started', async () => {
    const { activities } = await listTalentWorkshops(talentId, NOW);
    expect(activities.map((a) => a.slug)).toEqual([
      slug('started'),
      slug('past'),
    ]);
    expect(await resolveWorkshopEntry(talentId, slug('started'), NOW)).not.toBe(
      null,
    );
  });

  it('reads « today » on each event’s own campus clock', async () => {
    // 22:00 in Paris, already 01:00 tomorrow in Saint-Denis.
    const late = new Date('2026-10-28T21:00:00Z');
    const { today, activities } = await listTalentWorkshops(talentId, late);
    expect(today.map((a) => a.slug)).toContain(slug('today'));
    expect(today.map((a) => a.slug)).not.toContain(slug('reunion'));
    expect(activities.map((a) => a.slug)).toContain(slug('reunion'));
  });
});

/**
 * The subjects « en autonomie » (#584), read through the same two doors: a
 * talent who already did the day's subject picks one of them alone, while
 * their event offers a subject of its own at that moment, and its XP go to
 * that event.
 */
describe('which subjects « en autonomie » a talent is offered (integration)', () => {
  const stamp = Date.now();
  /** Wednesday 28 October 2026, 11:00 in Paris. */
  const NOW = new Date('2026-10-28T10:00:00Z');
  /** A month later: the coding club is over. */
  const LATER = new Date('2026-11-28T10:00:00Z');
  const sfDay = (key: string) => new Date(`${key}T00:00:00Z`);
  const slug = (name: string) => `alone-${name}-${stamp}`;

  let campusId = '';
  let instanceId = '';
  const activityIds = new Map<string, string>();
  const talents = new Map<string, string>();
  const eventIds = new Map<string, string>();

  async function event(
    name: string,
    date: Date,
    offers: string[],
    /** The half-day of `date` its subjects are offered on, if not all day. */
    slot: 'morning' | 'afternoon' | null = null,
  ) {
    const row = await prisma.event.create({
      data: {
        titre: `${name} ${stamp}`,
        campusId,
        date,
        devActivatedAt: date,
        modules: { create: { moduleKey: 'inscrits' } },
      },
    });
    for (const [position, offered] of offers.entries()) {
      await prisma.eventConfig_Workshop.create({
        data: {
          eventId: row.id,
          activityId: activityIds.get(offered)!,
          position,
          ...(slot ? { day: date, slot } : {}),
        },
      });
    }
    eventIds.set(name, row.id);
    return row.id;
  }

  async function talent(name: string, eventId: string, shownInDevSpace = true) {
    const row = await prisma.talent.create({
      data: { prenom: name, nom: 'Autonomie' },
    });
    // A masked enrolment carries the Salesforce status that masks it.
    await prisma.participation.create({
      data: {
        talentId: row.id,
        eventId,
        campusId,
        ...(shownInDevSpace
          ? {}
          : { shownInDevSpace: false, sfMemberStatus: 'DESISTE' }),
      },
    });
    talents.set(name, row.id);
  }

  const shown = async (name: string, now: Date) => {
    const workshops = await listTalentWorkshops(talents.get(name)!, now);
    const ours = (list: { slug: string }[]) =>
      list.map((a) => a.slug).filter((s) => s.endsWith(`-${stamp}`));
    return {
      today: ours(workshops.today),
      selfGuided: ours(workshops.selfGuided),
      activities: ours(workshops.activities),
    };
  };

  beforeAll(async () => {
    assertTestDatabase();
    campusId = (
      await prisma.campus.create({
        data: { name: `Test Alone ${stamp}`, timezone: 'Europe/Paris' },
      })
    ).id;
    instanceId = (
      await prisma.workshop_Instance.create({
        data: {
          slug: `alone-host-${stamp}`,
          baseUrl: 'https://alone.ctfd.invalid',
        },
      })
    ).id;
    for (const [name, selfGuided] of [
      ['day', false],
      ['alone', true],
      ['both', true],
    ] as const) {
      const row = await prisma.workshop_Activity.create({
        data: {
          slug: slug(name),
          instanceId,
          label: `Sujet ${name}`,
          selfGuided,
        },
      });
      activityIds.set(name, row.id);
    }

    const club = await event('Club', sfDay('2026-10-28'), ['day', 'both']);
    const tomorrow = await event('Demain', sfDay('2026-10-29'), ['day']);
    const forum = await event('Forum', sfDay('2026-10-28'), []);
    // Its subject is for the afternoon, and NOW is 11:00.
    const afternoon = await event(
      'Apres-midi',
      sfDay('2026-10-28'),
      ['day'],
      'afternoon',
    );
    await talent('at-club', club);
    await talent('tomorrow', tomorrow);
    await talent('at-forum', forum);
    await talent('morning-off', afternoon);
    await talent('masked', club, false);
    await talent('unenrolled', club);
  });

  afterAll(async () => {
    try {
      await prisma.talent.deleteMany({
        where: { id: { in: [...talents.values()] } },
      });
      await prisma.event.deleteMany({ where: { campusId } });
      await prisma.workshop_Activity.deleteMany({
        where: { id: { in: [...activityIds.values()] } },
      });
      await prisma.workshop_Instance.deleteMany({ where: { id: instanceId } });
      await prisma.campus.deleteMany({ where: { id: campusId } });
    } catch {
      // ignore: the test database is disposable
    }
  });

  it('offers them beside the day’s subject while an event of activities runs (AC1)', async () => {
    expect(await shown('at-club', NOW)).toEqual({
      today: [slug('day'), slug('both')],
      // One the event offers itself is the event's, not a way out of it.
      selfGuided: [slug('alone')],
      activities: [],
    });
  });

  it('offers none without a subject of the event on now, and refuses their entry (AC4)', async () => {
    for (const name of ['tomorrow', 'at-forum', 'morning-off', 'masked']) {
      expect((await shown(name, NOW)).selfGuided).toEqual([]);
      expect(
        await resolveWorkshopEntry(talents.get(name)!, slug('alone'), NOW),
      ).toBe(null);
    }
  });

  it('opens them with the event’s subject of the moment, and not before', async () => {
    /** The same Wednesday, 15:00 in Paris: the afternoon's subject is on. */
    const AFTERNOON = new Date('2026-10-28T14:00:00Z');
    expect(await shown('morning-off', AFTERNOON)).toEqual({
      today: [slug('day')],
      selfGuided: [slug('alone'), slug('both')],
      activities: [],
    });
  });

  it('pins the XP of a first entry to the running event (AC3), and keeps it theirs once over', async () => {
    const talentId = talents.get('at-club')!;
    const entry = await resolveWorkshopEntry(talentId, slug('alone'), NOW);
    expect(entry?.eventId).toBe(eventIds.get('Club'));
    await enterWorkshop(talentId, entry!);
    const walk = await prisma.workshop_Participation.findUniqueOrThrow({
      where: {
        talentId_activityId: {
          talentId,
          activityId: activityIds.get('alone')!,
        },
      },
      select: { eventId: true },
    });
    expect(walk.eventId).toBe(eventIds.get('Club'));

    expect(await shown('at-club', LATER)).toMatchObject({
      selfGuided: [],
      activities: expect.arrayContaining([slug('alone')]),
    });
    expect(
      (await resolveWorkshopEntry(talentId, slug('alone'), LATER))?.eventId,
    ).toBe(eventIds.get('Club'));
  });

  it('closes a started one with the enrolment it was pinned through, as an event’s own', async () => {
    const talentId = talents.get('unenrolled')!;
    const entry = await resolveWorkshopEntry(talentId, slug('alone'), NOW);
    await enterWorkshop(talentId, entry!);
    // A full Salesforce sync deletes the enrolment.
    await prisma.participation.deleteMany({
      where: { talentId, eventId: eventIds.get('Club')! },
    });

    expect(await shown('unenrolled', LATER)).toEqual({
      today: [],
      selfGuided: [],
      activities: [],
    });
    expect(await resolveWorkshopEntry(talentId, slug('alone'), LATER)).toBe(
      null,
    );
  });
});
