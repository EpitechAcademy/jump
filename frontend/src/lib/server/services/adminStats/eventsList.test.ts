/**
 * The events directory, whose reason to exist is an address rather than a figure:
 * before it, the id of an event that was visible and had not happened yet was
 * returned by no read at all.
 *
 * So what is worth pinning is the filtering (a state filter that answers with the
 * wrong bucket is worse than none), the cap, and the tier split - a leadership row
 * carrying configuration state would hand a steering credential a screen it has no
 * business reading.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AdminEventVM } from '#lib/server/services/events.ts';

const listAdminEvents = vi.fn();
vi.mock('#lib/server/services/events.ts', () => ({
  EventService: { listAdminEvents: () => listAdminEvents() },
}));

const participationGroupBy = vi.fn();
const categoryFindMany = vi.fn();
vi.mock('#lib/server/db.ts', () => ({
  prisma: {
    participation: { groupBy: (args: unknown) => participationGroupBy(args) },
    eventConfig_Category: {
      findMany: (args: unknown) => categoryFindMany(args),
    },
  },
}));

const { getEventsConfigList, getEventsDirectory, EVENTS_LIST_LIMIT } =
  await import('./eventsList');

/** Minimal AdminEventVM: only the fields either projection reads carry meaning. */
function event(over: Partial<AdminEventVM> = {}): AdminEventVM {
  return {
    id: 'evt',
    titre: 'Lille-12-02-2026-CodingClub',
    publicName: 'Coding Club',
    displayName: 'Coding Club',
    cohortNoun: 'participant',
    campusId: 'campus_lille',
    campusName: 'Lille',
    dateLabel: '12 fév. 2026',
    dateTs: 0,
    createdTs: 0,
    schoolYearLabel: '2025-2026',
    schoolYearStart: 2025,
    startTime: '',
    status: 'upcoming',
    synced: true,
    devActivated: true,
    configState: 'shown',
    endDate: '2026-02-26',
    modules: ['inscrits'],
    moduleSettings: {},
    feedbackFormId: '',
    participations: 10,
    ...over,
  } as AdminEventVM;
}

beforeEach(() => {
  listAdminEvents.mockReset();
  participationGroupBy.mockReset().mockResolvedValue([]);
  categoryFindMany
    .mockReset()
    .mockResolvedValue([{ key: 'stage' }, { key: 'stage-troisieme' }]);
});

describe('getEventsConfigList', () => {
  // `participants` is the dev-space count. Reported alone, it read as "this
  // event has 2 enrolments" for one holding 5 (#368): the masked side and the
  // total Jump holds travel beside it, both computed here rather than left to
  // the consumer, and an event with none masked says 0 rather than nothing.
  it('reports the enrolments Jump holds, and how many the dev space masks', async () => {
    listAdminEvents.mockResolvedValue([
      event({ id: 'nancy', participations: 2 }),
      event({ id: 'lille', participations: 7 }),
    ]);
    participationGroupBy.mockResolvedValue([
      { eventId: 'nancy', _count: { _all: 3 } },
    ]);

    const rows = (await getEventsConfigList()).list.value;

    expect(
      rows.map((r) => [
        r.eventId,
        r.participants,
        r.hiddenFromDevSpace,
        r.syncedEnrolments,
      ]),
    ).toEqual([
      ['nancy', 2, 3, 5],
      ['lille', 7, 0, 7],
    ]);
  });

  // The whole point: this state was reachable through no read before.
  it('returns the id of an event that is already visible and not yet past', async () => {
    listAdminEvents.mockResolvedValue([
      event({ id: 'live', configState: 'shown', status: 'ongoing' }),
    ]);

    const answer = await getEventsConfigList({}, { state: 'shown' });

    expect(answer.list.value.map((row) => row.eventId)).toEqual(['live']);
  });

  it('filters on the configuration state', async () => {
    listAdminEvents.mockResolvedValue([
      event({ id: 'a', configState: 'shown' }),
      event({ id: 'b', configState: 'ready', devActivated: false }),
      event({ id: 'c', configState: 'unconfigured', modules: [] }),
    ]);

    const ready = await getEventsConfigList({}, { state: 'ready' });

    expect(ready.list.value.map((row) => row.eventId)).toEqual(['b']);
    expect(ready.events.value).toBe(1);
  });

  // `to_prepare` is not a configuration state: it folds in the calendar, because
  // an event that is over needs nothing whatever its config says.
  it('treats to_prepare as the readiness bucket, so a past event never qualifies', async () => {
    listAdminEvents.mockResolvedValue([
      event({ id: 'todo', configState: 'ready', status: 'upcoming' }),
      event({ id: 'over', configState: 'ready', status: 'past' }),
    ]);

    const answer = await getEventsConfigList({}, { state: 'to_prepare' });

    expect(answer.list.value.map((row) => row.eventId)).toEqual(['todo']);
  });

  // The order of what to act on, which is also what makes this the list of
  // events to prepare: soonest first while they are coming, and a past event
  // never pushes an upcoming one out of a capped page.
  it('lists what is coming soonest first, then what is over most recent first', async () => {
    const day = 86_400_000;
    listAdminEvents.mockResolvedValue([
      event({ id: 'past-recent', status: 'past', dateTs: 9 * day }),
      event({ id: 'later', status: 'upcoming', dateTs: 30 * day }),
      event({ id: 'past-old', status: 'past', dateTs: 1 * day }),
      event({ id: 'now', status: 'ongoing', dateTs: 10 * day }),
      event({ id: 'soon', status: 'upcoming', dateTs: 20 * day }),
    ]);

    const answer = await getEventsConfigList();

    expect(answer.list.value.map((row) => row.eventId)).toEqual([
      'now',
      'soon',
      'later',
      'past-recent',
      'past-old',
    ]);
  });

  it('filters on the point of life', async () => {
    listAdminEvents.mockResolvedValue([
      event({ id: 'now', status: 'ongoing' }),
      event({ id: 'later', status: 'upcoming' }),
    ]);

    const answer = await getEventsConfigList({}, { status: 'ongoing' });

    expect(answer.list.value.map((row) => row.eventId)).toEqual(['now']);
  });

  // What an admin reaches for to move one format into a category of its own:
  // the stages, among hundreds of events, before a badge is written on them.
  it('filters on the category, and refuses one that does not exist', async () => {
    const category = (key: string) => ({ key, label: key }) as never;
    listAdminEvents.mockResolvedValue([
      event({ id: 'seconde', category: category('stage') }),
      event({ id: 'troisieme', category: category('stage-troisieme') }),
      event({ id: 'none', category: null }),
    ]);

    const answer = await getEventsConfigList({}, { categoryKey: 'stage' });
    expect(answer.list.value.map((row) => row.eventId)).toEqual(['seconde']);
    expect(answer.filters.category).toBe('stage');

    await expect(
      getEventsConfigList({}, { categoryKey: 'stages' }),
    ).rejects.toThrow('Les clés existantes sont : stage, stage-troisieme.');
  });

  // Two lists a reader compares: what is unset, and what actually blocks. A
  // missing cohort noun belongs to the first and to neither of the second.
  it('separates what is unset from what blocks the activation', async () => {
    listAdminEvents.mockResolvedValue([
      event({ cohortNoun: null, devActivated: false, configState: 'ready' }),
    ]);

    const [row] = (await getEventsConfigList()).list.value;

    expect(row.missing).toContain('nom des participants');
    expect(row.activationBlockers).toEqual([]);
  });

  it('reports the total and flags the cap without silently shortening it', async () => {
    listAdminEvents.mockResolvedValue(
      Array.from({ length: EVENTS_LIST_LIMIT + 3 }, (_, i) =>
        event({ id: `e${i}` }),
      ),
    );

    const answer = await getEventsConfigList();

    expect(answer.events.value).toBe(EVENTS_LIST_LIMIT + 3);
    expect(answer.list.value).toHaveLength(EVENTS_LIST_LIMIT);
    expect(answer.truncated).toBe(true);
  });
});

describe('getEventsDirectory', () => {
  it('carries the identity a steering answer needs', async () => {
    listAdminEvents.mockResolvedValue([
      event({ id: 'evt', participations: 42 }),
    ]);

    const [row] = (await getEventsDirectory()).list.value;

    expect(row).toEqual({
      eventId: 'evt',
      event: 'Coding Club',
      campus: 'Lille',
      dateLabel: '12 fév. 2026',
      schoolYear: '2025-2026',
      status: 'upcoming',
      participants: 42,
    });
  });

  // The tier split is the reason there are two projections rather than one
  // operation answering differently depending on who asked.
  it('carries no configuration state and no Salesforce name', async () => {
    listAdminEvents.mockResolvedValue([event()]);

    const [row] = (await getEventsDirectory()).list.value;

    expect(row).not.toHaveProperty('configState');
    expect(row).not.toHaveProperty('missing');
    expect(row).not.toHaveProperty('activationBlockers');
    expect(row).not.toHaveProperty('salesforceName');
    expect(row).not.toHaveProperty('modules');
  });
});
