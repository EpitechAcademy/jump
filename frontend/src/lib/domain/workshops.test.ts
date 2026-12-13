import { describe, it, expect } from 'vitest';
import type { EventLifecycleStatus } from './eventLifecycle';
import {
  activitiesToDoCount,
  isOfferedNow,
  journeyActivities,
  selectWorkshopOfferings,
  selfGuidedOfferingRows,
  workshopGrantSourceId,
  workshopSlugFromSourceId,
  type WorkshopActivity,
  eventMoments,
  momentOutsideEvent,
} from './workshops';

const offering = (
  activityId: string,
  day: string,
  status: EventLifecycleStatus,
  position = 0,
  eventId = `${activityId}@${day}`,
  offeredNow = true,
) => ({
  activityId,
  eventDate: new Date(`${day}T00:00:00Z`),
  status,
  position,
  eventId,
  offeredNow,
  selfGuided: false,
});

const none = new Set<string>();

describe('selectWorkshopOfferings', () => {
  it('offers nothing before the event has started', () => {
    expect(
      selectWorkshopOfferings(
        [offering('pacman', '2026-10-28', 'upcoming')],
        none,
      ),
    ).toEqual([]);
  });

  it('offers it from the first day, as today, and for good afterwards', () => {
    const [today] = selectWorkshopOfferings(
      [offering('pacman', '2026-10-28', 'ongoing')],
      none,
    );
    expect(today).toMatchObject({ activityId: 'pacman', today: true });

    const [later] = selectWorkshopOfferings(
      [offering('pacman', '2026-10-28', 'past')],
      none,
    );
    expect(later).toMatchObject({ activityId: 'pacman', today: false });
  });

  it('keeps what a talent already started, even if only a future event offers it', () => {
    const [kept] = selectWorkshopOfferings(
      [offering('pacman', '2026-12-02', 'upcoming')],
      new Set(['pacman']),
    );
    expect(kept).toMatchObject({ activityId: 'pacman', today: false });
  });

  it('prefers an event that has run over a future one, for a talent already on it', () => {
    const rows = [
      offering('pacman', '2026-09-16', 'past'),
      offering('pacman', '2026-10-10', 'upcoming'),
    ];
    expect(selectWorkshopOfferings(rows, new Set(['pacman']))).toEqual([
      expect.objectContaining({ eventId: 'pacman@2026-09-16' }),
    ]);
  });

  it('resolves an activity offered twice to today, then to the most recent', () => {
    const rows = [
      offering('pacman', '2026-03-11', 'past'),
      offering('pacman', '2026-10-28', 'ongoing'),
      offering('pacman', '2026-12-02', 'upcoming'),
    ];
    expect(selectWorkshopOfferings(rows, none)).toEqual([
      expect.objectContaining({ eventId: 'pacman@2026-10-28', today: true }),
    ]);
    expect(
      selectWorkshopOfferings(
        [
          offering('pacman', '2026-03-11', 'past'),
          offering('pacman', '2026-05-06', 'past'),
        ],
        none,
      ),
    ).toEqual([expect.objectContaining({ eventId: 'pacman@2026-05-06' })]);
  });

  it('lists the newest event first, then in the event’s own order', () => {
    const rows = [
      offering('linux', '2026-03-11', 'past', 0),
      offering('pacman', '2026-10-28', 'ongoing', 1, 'camp'),
      offering('santa', '2026-10-28', 'ongoing', 0, 'camp'),
    ];
    expect(
      selectWorkshopOfferings(rows, none).map((o) => o.activityId),
    ).toEqual(['santa', 'pacman', 'linux']);
  });

  // Two events of the same day, both offering one subject: whichever is chosen
  // pins its event and campus on a first entry, so it cannot depend on the
  // order the database happened to return the enrolments in.
  it('resolves a tie between two events of the same day the same way every time', () => {
    const club = offering('pacman', '2026-10-28', 'ongoing', 0, 'evt-b');
    const camp = offering('pacman', '2026-10-28', 'ongoing', 0, 'evt-a');
    for (const rows of [
      [club, camp],
      [camp, club],
    ]) {
      expect(selectWorkshopOfferings(rows, none)).toEqual([
        expect.objectContaining({ eventId: 'evt-a' }),
      ]);
    }
  });

  it('keeps a running event’s activity offered at another moment off today, but in the list', () => {
    const [later] = selectWorkshopOfferings(
      [offering('pacman', '2026-10-28', 'ongoing', 0, 'camp', false)],
      none,
    );
    expect(later).toMatchObject({ activityId: 'pacman', today: false });
  });

  it('resolves an activity two running events offer to the one offering it now', () => {
    const rows = [
      offering('pacman', '2026-10-28', 'ongoing', 0, 'evt-a', false),
      offering('pacman', '2026-10-28', 'ongoing', 0, 'evt-b', true),
    ];
    expect(selectWorkshopOfferings(rows, none)).toEqual([
      expect.objectContaining({ eventId: 'evt-b', today: true }),
    ]);
  });

  it('keeps two events of the same day apart, in the same order every time', () => {
    const rows = [
      offering('santa', '2026-10-28', 'ongoing', 0, 'evt-b'),
      offering('linux', '2026-10-28', 'ongoing', 1, 'evt-a'),
      offering('pacman', '2026-10-28', 'ongoing', 0, 'evt-a'),
    ];
    const expected = ['pacman', 'linux', 'santa'];
    expect(
      selectWorkshopOfferings(rows, none).map((o) => o.activityId),
    ).toEqual(expected);
    expect(
      selectWorkshopOfferings([...rows].reverse(), none).map(
        (o) => o.activityId,
      ),
    ).toEqual(expected);
  });
});

describe('the subjects « en autonomie »', () => {
  const rayban = { id: 'rayban' };
  const santa = { id: 'santa' };
  /** One of an event's own subjects, as `offeredWorkshops` reads it. */
  const own = (
    eventId: string,
    status: EventLifecycleStatus,
    offeredNow: boolean,
  ) => ({
    eventId,
    campusId: 'lille',
    eventDate: new Date('2026-10-28T00:00:00Z'),
    status,
    offeredNow,
  });
  const walk = (activityId: string, status: EventLifecycleStatus) => ({
    activityId,
    eventId: 'club',
    campusId: 'lille',
    eventDate: new Date('2026-09-16T00:00:00Z'),
    status,
  });

  it('are opened by an event offering a subject of its own now, and by no other', () => {
    const rows = selfGuidedOfferingRows({
      ownRows: [
        own('club', 'ongoing', true),
        // Two of its subjects on now open the list once.
        own('club', 'ongoing', true),
        // Its subject is for another moment: a visit, a talk, lunch.
        own('stage', 'ongoing', false),
        // `offeredNow` already says false for an enrolment the dev space
        // masks; a past or coming event offers nothing now either.
        own('masked', 'ongoing', false),
        own('camp', 'upcoming', true),
        own('forum', 'past', true),
      ],
      activities: [rayban, santa],
      started: [],
    });
    expect(rows.map((r) => `${r.activityId}@${r.eventId}`)).toEqual([
      'rayban@club',
      'santa@club',
    ]);
    expect(rows.every((r) => r.selfGuided && r.offeredNow)).toBe(true);
  });

  it('stay offered through the event a started one is pinned to, once it is over', () => {
    const rows = selfGuidedOfferingRows({
      ownRows: [],
      activities: [rayban, santa],
      started: [
        walk('santa', 'past'),
        // A walk on a subject no longer self-guided is not one of these.
        walk('pacman', 'past'),
      ],
    });
    expect(rows).toEqual([
      expect.objectContaining({
        activityId: 'santa',
        eventId: 'club',
        offeredNow: false,
      }),
    ]);
  });

  it('are open now while their event offers a subject now, and never the day’s subject', () => {
    const [open] = selectWorkshopOfferings(
      selfGuidedOfferingRows({
        ownRows: [own('club', 'ongoing', true)],
        activities: [rayban],
        started: [],
      }),
      none,
    );
    expect(open).toMatchObject({ today: false, selfGuidedNow: true });

    // Started, its event still running but offering no subject at this
    // moment: it waits among the other activities, as the event's own does.
    const [between] = selectWorkshopOfferings(
      selfGuidedOfferingRows({
        ownRows: [own('club', 'ongoing', false)],
        activities: [rayban],
        started: [walk('rayban', 'ongoing')],
      }),
      new Set(['rayban']),
    );
    expect(between).toMatchObject({ today: false, selfGuidedNow: false });

    const [later] = selectWorkshopOfferings(
      selfGuidedOfferingRows({
        ownRows: [],
        activities: [rayban],
        started: [walk('rayban', 'past')],
      }),
      new Set(['rayban']),
    );
    expect(later).toMatchObject({ today: false, selfGuidedNow: false });
  });

  it('give way to the event’s own link when the event offers the same subject', () => {
    const link = offering('rayban', '2026-10-28', 'ongoing', 0, 'club', false);
    const [self] = selfGuidedOfferingRows({
      ownRows: [own('club', 'ongoing', true)],
      activities: [rayban],
      started: [],
    });
    for (const rows of [
      [link, self!],
      [self!, link],
    ]) {
      expect(selectWorkshopOfferings(rows, none)).toEqual([
        expect.objectContaining({ selfGuided: false, selfGuidedNow: false }),
      ]);
    }
  });
});

describe('momentOutsideEvent', () => {
  // Wednesday 28 to Friday 30 October 2026, arriving at 14:00 on the first day.
  const camp = eventMoments(
    {
      date: new Date('2026-10-27T23:00:00Z'),
      endDate: new Date('2026-10-30T22:59:00Z'),
      startMinutes: 14 * 60,
    },
    'Europe/Paris',
  );

  it('lets a moment with no day, or on one of its days, fall on the event', () => {
    expect(momentOutsideEvent({ day: null, slot: null }, camp)).toBeNull();
    expect(
      momentOutsideEvent({ day: '2026-10-29', slot: 'morning' }, camp),
    ).toBeNull();
    expect(
      momentOutsideEvent({ day: '2026-10-28', slot: 'afternoon' }, camp),
    ).toBeNull();
  });

  it('finds a day the event does not span', () => {
    expect(momentOutsideEvent({ day: '2026-11-02', slot: null }, camp)).toBe(
      'day',
    );
  });

  it('finds the morning of a first day that starts in the afternoon', () => {
    expect(
      momentOutsideEvent({ day: '2026-10-28', slot: 'morning' }, camp),
    ).toBe('morning');
  });
});

describe('isOfferedNow', () => {
  const at = (today: string, hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return { today, minutes: h * 60 + m };
  };

  it('offers an activity with no day at every moment of the event', () => {
    expect(
      isOfferedNow({ day: null, slot: null }, at('2026-10-28', '08:00')),
    ).toBe(true);
  });

  it('offers a day-bound activity on that campus day only', () => {
    const moment = { day: '2026-10-28', slot: null };
    expect(isOfferedNow(moment, at('2026-10-28', '17:30'))).toBe(true);
    expect(isOfferedNow(moment, at('2026-10-29', '09:00'))).toBe(false);
  });

  it('turns the morning into the afternoon at 13:00, as émargement does', () => {
    const morning = { day: '2026-10-28', slot: 'morning' as const };
    const afternoon = { day: '2026-10-28', slot: 'afternoon' as const };
    expect(isOfferedNow(morning, at('2026-10-28', '12:59'))).toBe(true);
    expect(isOfferedNow(afternoon, at('2026-10-28', '12:59'))).toBe(false);
    expect(isOfferedNow(morning, at('2026-10-28', '13:00'))).toBe(false);
    expect(isOfferedNow(afternoon, at('2026-10-28', '13:00'))).toBe(true);
  });

  it('never offers a half-day on another day', () => {
    expect(
      isOfferedNow(
        { day: '2026-10-28', slot: 'afternoon' },
        at('2026-10-29', '14:00'),
      ),
    ).toBe(false);
  });
});

describe('activitiesToDoCount', () => {
  const activity = (
    slug: string,
    solved: number,
    total: number,
  ): WorkshopActivity => ({
    slug,
    eventId: 'club',
    slot: null,
    label: slug,
    solvedSteps: solved,
    totalSteps: total,
    startedAt: null,
    cover: { tagline: null, media: null, poster: null, mascot: null },
  });

  it('counts the unfinished ones, one CTFd has not counted yet included', () => {
    expect(
      activitiesToDoCount([
        activity('snake', 0, 0),
        activity('pacman', 3, 10),
        activity('linux', 12, 12),
      ]),
    ).toBe(2);
  });
  it('leaves a subject « en autonomie » never started off the journey', () => {
    const started = {
      ...activity('rayban', 1, 10),
      startedAt: new Date('2026-10-28T10:00:00Z'),
    };
    expect(
      journeyActivities({
        today: [activity('pacman', 0, 10)],
        selfGuided: [activity('santa', 0, 0), started],
        activities: [activity('linux', 2, 12)],
      }).map((a) => a.slug),
    ).toEqual(['pacman', 'linux', 'rayban']);
  });
});

describe('the activity grant id', () => {
  it('reads the activity slug back out of what it composed', () => {
    const sourceId = workshopGrantSourceId('pacman-ia', 'sd_tal_paris_0001');
    expect(sourceId).toBe('pacman-ia:sd_tal_paris_0001');
    expect(workshopSlugFromSourceId(sourceId)).toBe('pacman-ia');
  });

  it('answers null for anything it did not compose', () => {
    // A `reward` grant's sourceId reaching this parser must not produce a slug
    // the timeline would then fail to resolve into a label.
    expect(workshopSlugFromSourceId(null)).toBeNull();
    expect(workshopSlugFromSourceId('')).toBeNull();
  });
});
