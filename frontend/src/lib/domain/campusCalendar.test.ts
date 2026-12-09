import { describe, expect, it } from 'vitest';
import {
  buildCampusCalendar,
  calendarYearOf,
  calendarYearOfEvent,
  type CalendarEventInput,
  type CalendarPaint,
  type CalendarWeighting,
  type CampusCalendar,
} from './campusCalendar';

const CAMP = {
  key: 'camp',
  label: 'Camp',
  color: '#ff5f3a',
  keyEvent: false,
};

function event(
  over: Partial<CalendarEventInput> & Pick<CalendarEventInput, 'id'>,
): CalendarEventInput {
  return {
    name: over.id,
    campaign: null,
    first: '2026-10-27',
    last: '2026-10-27',
    category: CAMP,
    status: 'upcoming',
    shownEnrolments: 12,
    ...over,
  };
}

function build(
  events: CalendarEventInput[],
  over: {
    departement?: string | null;
    schoolYear?: string;
    paint?: CalendarPaint;
    weighting?: CalendarWeighting;
  } = {},
): CampusCalendar {
  return buildCampusCalendar({
    schoolYear: over.schoolYear ?? '2026-2027',
    today: '2026-10-26',
    departement: over.departement === undefined ? '69' : over.departement,
    events,
    paint: over.paint,
    weighting: over.weighting,
  });
}

const cell = (calendar: CampusCalendar, day: string) =>
  calendar.months
    .find((m) => m.key === day.slice(0, 7))!
    .cells.find((c) => c.day === day)!;

describe('buildCampusCalendar grid', () => {
  it('should lay the school year out from August to July, Monday first', () => {
    // Arrange / Act
    const calendar = build([]);

    // Assert: 1 August 2026 is a Saturday.
    expect(calendar.months.map((m) => m.key)).toEqual([
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-04',
      '2027-05',
      '2027-06',
      '2027-07',
    ]);
    expect(calendar.months[0].leadingBlanks).toBe(5);
    expect(calendar.months[0].cells).toHaveLength(31);
  });

  it('should break a band at the end of a week and of a month', () => {
    // Arrange: Friday 30 October to Tuesday 3 November 2026.
    const calendar = build([
      event({ id: 'hal', first: '2026-10-30', last: '2026-11-03' }),
    ]);

    // Act
    const runs = [
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
    ].map((day) => {
      const { startsRun, endsRun } = cell(calendar, day).painted!;
      return [startsRun, endsRun];
    });

    // Assert
    expect(runs).toEqual([
      [true, false],
      [false, true],
      [true, true],
      [true, false],
      [false, true],
    ]);
  });

  it('should paint the longest event and name both on a shared day', () => {
    // Arrange
    const calendar = build([
      event({ id: 'club', first: '2026-10-28', last: '2026-10-28' }),
      event({ id: 'camp', first: '2026-10-27', last: '2026-10-30' }),
    ]);

    // Act
    const shared = cell(calendar, '2026-10-28');

    // Assert
    expect(shared.painted?.id).toBe('camp');
    expect(shared.eventIds).toEqual(['camp', 'club']);
    expect(shared.painted).toMatchObject({ startsRun: false, endsRun: false });
  });

  it('should grey the days without school, under an event only where none is painted', () => {
    // Arrange: Toussaint 2026 in zone A runs 17 October to 1 November.
    const calendar = build([
      event({ id: 'hal', first: '2026-10-28', last: '2026-10-30' }),
    ]);

    // Act
    const before = cell(calendar, '2026-10-27');
    const during = cell(calendar, '2026-10-28');
    const holiday = cell(calendar, '2026-11-01');

    // Assert
    expect(before.off).toMatchObject({
      kind: 'vacances',
      startsRun: false,
      endsRun: true,
    });
    expect(during.off).toBeNull();
    expect(holiday.off).toMatchObject({ kind: 'ferie', name: 'Toussaint' });
    expect(calendar.legend.offDays).toBe('known');
  });

  it('should grey nothing for a campus without a département', () => {
    // Arrange / Act
    const calendar = build([], { departement: null });

    // Assert
    expect(calendar.months.flatMap((m) => m.cells).some((c) => c.off)).toBe(
      false,
    );
    expect(calendar.legend.offDays).toBe('none');
  });

  it('should keep the public holidays of a year whose school holidays are not published', () => {
    // Arrange / Act: La Réunion's 2027-2028 calendar is not out yet.
    const calendar = build([], { departement: '974', schoolYear: '2027-2028' });

    // Assert
    expect(calendar.legend.offDays).toBe('publicOnly');
    expect(cell(calendar, '2027-12-20').off?.kind).toBe('ferie');
  });

  it('should mark today and the current month', () => {
    // Arrange / Act
    const calendar = build([]);

    // Assert
    expect(cell(calendar, '2026-10-26').today).toBe(true);
    expect(
      calendar.months.filter((m) => m.isCurrent).map((m) => m.key),
    ).toEqual(['2026-10']);
  });
});

describe('buildCampusCalendar shortest first', () => {
  it('should give a shared day to the shortest event and run the longer band on under it', () => {
    // Arrange: a club held on the Wednesday of a camp's week.
    const calendar = build(
      [
        event({ id: 'club', first: '2026-10-28', last: '2026-10-28' }),
        event({ id: 'camp', first: '2026-10-27', last: '2026-10-30' }),
      ],
      { paint: 'shortest' },
    );

    // Act
    const before = cell(calendar, '2026-10-27');
    const shared = cell(calendar, '2026-10-28');

    // Assert: the camp does not break on the club's day, and needs no dot,
    // since its other days open it.
    expect(shared.painted).toEqual({
      id: 'club',
      startsRun: true,
      endsRun: true,
    });
    expect(shared.under).toEqual({
      id: 'camp',
      startsRun: false,
      endsRun: false,
    });
    expect(before.painted).toMatchObject({ id: 'camp', endsRun: false });
    expect(shared.dots).toEqual([]);
  });

  it('should keep a dot for an event no day is given to', () => {
    // Arrange: two clubs on the same day, only one of which can take it.
    const calendar = build(
      [
        event({ id: 'a', first: '2026-10-28', last: '2026-10-28' }),
        event({ id: 'b', first: '2026-10-28', last: '2026-10-28' }),
      ],
      { paint: 'shortest' },
    );

    // Act
    const shared = cell(calendar, '2026-10-28');

    // Assert: `b` is no band under `a`, which no other day would explain.
    expect(shared.painted?.id).toBe('a');
    expect(shared.under).toBeNull();
    expect(shared.dots).toEqual(['b']);
  });
});

describe('buildCampusCalendar band weights', () => {
  it('should fill every band fully when nothing weighs them', () => {
    // Arrange / Act
    const calendar = build([
      event({ id: 'stage', first: '2026-11-16', last: '2026-11-27' }),
    ]);

    // Assert
    expect(calendar.events.stage.weight).toBe(3);
  });

  it('should lighten only a band of more than a week by duration', () => {
    // Arrange / Act
    const calendar = build(
      [
        event({ id: 'week', first: '2026-11-16', last: '2026-11-22' }),
        event({ id: 'stage', first: '2026-11-16', last: '2026-11-27' }),
      ],
      { weighting: 'duration' },
    );

    // Assert
    expect(calendar.events.week.weight).toBe(3);
    expect(calendar.events.stage.weight).toBe(1);
  });

  it('should fill by thirds of the rank in enrolments, not by share of the largest', () => {
    // Arrange: one cohort of 200 beside five small ones.
    const counts = { a: 5, b: 8, c: 12, d: 20, e: 23, big: 200 };
    const calendar = build(
      Object.entries(counts).map(([id, shownEnrolments]) =>
        event({ id, shownEnrolments }),
      ),
      { weighting: 'enrolments' },
    );

    // Act
    const weights = Object.fromEntries(
      Object.keys(counts).map((id) => [id, calendar.events[id].weight]),
    );

    // Assert
    expect(weights).toEqual({ a: 1, b: 1, c: 2, d: 2, e: 3, big: 3 });
  });
});

describe('buildCampusCalendar list and counts', () => {
  it('should list only the school year events, by date, grouped by month', () => {
    // Arrange: the summer camp of the year before still runs into August.
    const calendar = build([
      event({ id: 'dec', first: '2026-12-12', last: '2026-12-12' }),
      event({
        id: 'summer',
        first: '2026-07-27',
        last: '2026-08-02',
      }),
      event({ id: 'sep', first: '2026-09-16', last: '2026-09-16' }),
      event({ id: 'sep2', first: '2026-09-02', last: '2026-09-02' }),
    ]);

    // Act
    const groups = calendar.list.map((g) => [g.key, g.events.map((e) => e.id)]);

    // Assert
    expect(groups).toEqual([
      ['2026-09', ['sep2', 'sep']],
      ['2026-12', ['dec']],
    ]);
    expect(cell(calendar, '2026-08-01').painted?.id).toBe('summer');
    expect(calendar.months[0].eventCount).toBe(0);
    expect(calendar.months[1].eventCount).toBe(2);
  });

  it('should list an event starting on 31 July in the July it is painted in', () => {
    // Arrange: Jump's school year turns on 31 July, so 31 July 2027 opens
    // 2027-2028, but the 2026-2027 grid is where that day is drawn.
    const calendar = build([
      event({ id: 'eve', first: '2027-07-31', last: '2027-07-31' }),
      event({ id: 'before', first: '2026-07-31', last: '2026-07-31' }),
    ]);

    // Act
    const july = calendar.months.at(-1)!;

    // Assert
    expect(calendar.list.map((g) => g.events.map((e) => e.id))).toEqual([
      ['eve'],
    ]);
    expect(july.eventCount).toBe(1);
    expect(cell(calendar, '2027-07-31').painted?.id).toBe('eve');
  });

  it('should say a school year without events is empty', () => {
    // Arrange / Act
    const calendar = build([
      event({
        id: 'old',
        first: '2026-07-27',
        last: '2026-08-02',
      }),
    ]);

    // Assert
    expect(calendar.empty).toBe(true);
  });
});

describe('buildCampusCalendar events', () => {
  it('should count the days to an upcoming start on the campus calendar', () => {
    // Arrange / Act
    const calendar = build([
      event({ id: 'soon', first: '2026-10-28', last: '2026-10-28' }),
      event({ id: 'now', first: '2026-10-26', status: 'ongoing' }),
    ]);

    // Assert
    expect(calendar.events.soon.daysUntilStart).toBe(2);
    expect(calendar.events.now.daysUntilStart).toBeNull();
  });

  it.each([
    [
      '2026-09-16',
      '2026-09-16',
      '16 sept.',
      'mercredi 16 septembre 2026 · 1 jour',
    ],
    [
      '2026-10-27',
      '2026-10-30',
      'du 27 au 30 oct.',
      'du 27 au 30 octobre 2026 · 4 jours',
    ],
    [
      '2027-02-26',
      '2027-03-02',
      'du 26 févr. au 2 mars',
      'du 26 février au 2 mars 2027 · 5 jours',
    ],
    [
      '2026-12-30',
      '2027-01-02',
      'du 30 déc. au 2 janv.',
      'du 30 décembre 2026 au 2 janvier 2027 · 4 jours',
    ],
  ])('should name the days %s to %s', (first, last, short, long) => {
    // Arrange / Act
    const calendar = build([event({ id: 'e', first, last })]);

    // Assert
    expect(calendar.events.e.daysLabel).toBe(short);
    expect(calendar.events.e.daysLabelLong).toBe(long);
  });

  it('should paint a category with its colour and an uncategorised event with none', () => {
    // Arrange / Act
    const calendar = build([
      event({ id: 'camp' }),
      event({ id: 'bare', category: null }),
      event({
        id: 'club',
        category: {
          key: 'club',
          label: 'Coding Club',
          color: '#013afb',
          keyEvent: false,
        },
      }),
    ]);

    // Assert
    expect(calendar.events.camp.fill).toEqual({
      color: '#ff5f3a',
      ink: 'dark',
    });
    expect(calendar.events.club.fill).toEqual({
      color: '#013afb',
      ink: 'light',
    });
    expect(calendar.events.bare.fill).toBeNull();
    expect(calendar.legend.categories.map((c) => c.label)).toEqual([
      'Camp',
      'Coding Club',
    ]);
    expect(calendar.legend.uncategorized).toBe(true);
  });
});

describe('calendarYearOf', () => {
  it.each([
    ['2026-08-01', '2026-2027'],
    ['2026-10-26', '2026-2027'],
    ['2027-07-30', '2026-2027'],
    ['2027-07-31', '2026-2027'],
    ['2027-08-01', '2027-2028'],
  ])('should open %s on the %s grid', (day, year) => {
    // Arrange / Act / Assert: 31 July already opens the next school year,
    // but its cell is in the July closing this grid.
    expect(calendarYearOf(day)).toBe(year);
  });
});

describe('calendarYearOfEvent', () => {
  it.each([
    // 31 July at midnight in Paris: `schoolYearOf` already says 2027-2028,
    // but the event is listed in the July closing 2026-2027.
    ['2027-07-30T22:00:00Z', '2026-2027'],
    // 00:30 on 1 August in Paris, still 31 July in UTC: the campus clock
    // decides which grid lists it.
    ['2027-07-31T22:30:00Z', '2027-2028'],
  ])('should list an event starting at %s on the %s grid', (start, year) => {
    // Arrange / Act / Assert
    expect(calendarYearOfEvent(new Date(start), 'Europe/Paris')).toBe(year);
  });
});
