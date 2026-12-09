import {
  CalendarDate,
  endOfMonth,
  getDayOfWeek,
  parseDate,
} from '@internationalized/date';
import { inkOn, type FillInk } from '../design/color';
import type { EventCategoryTag } from './eventCategory';
import type { EventLifecycleStatus } from './eventLifecycle';
import { daysBetween, toDateKey, type DateKey } from './planningTime';
import { MOIS_FR } from './schoolYear';
import { knowsSchoolHolidays, offDays, type OffDay } from './schoolHolidays';

// ─── Campus calendar ───────────────────────────────────────────────────────
//
// The dev space's landing page: every event of a campus over one school year,
// as twelve small months (the year view) and as a list, with the days without
// school greyed. Pure, so the whole layout of the year is decided and tested
// here and the components only paint it.
//
// Everything is a campus-local `DateKey`. The caller reads each event's days on
// the campus clock once; from there no instant, and so no browser or pod
// timezone, can move a band by a day.

/** An event as the calendar needs it, its days already read on the campus clock. */
export type CalendarEventInput = {
  id: string;
  name: string;
  /**
   * The Salesforce campaign it comes from, when its public name hides it: a
   * glance to check the name against the campaign the dev has in mind.
   */
  campaign: string | null;
  first: DateKey;
  last: DateKey;
  category: EventCategoryTag | null;
  /** Read from `getEventStatus` on the server, never recomputed here. */
  status: EventLifecycleStatus;
  /** Enrolments shown in the dev space, never the count Jump holds. */
  shownEnrolments: number;
};

/** The colour an event is painted with, and the ink its day numbers take. */
export type CalendarFill = { color: string; ink: FillInk } | null;

/**
 * Which event takes a day several share.
 *
 * `longest` is the 2027 mockup's rule, whose own events never overlapped: the
 * longest takes the day and the others are a dot in its corner, so a stage of
 * five weeks hides every event held during it. `shortest` turns it over: the
 * shortest takes the day, laid on the band of the longer one, which shows on
 * its other days, so a day is one event and a dot is only an event no day
 * shows.
 */
export type CalendarPaint = 'longest' | 'shortest';

/**
 * What decides how strongly an event's band is filled.
 *
 * `duration` lightens a band of more than a week, whose surface would
 * otherwise outweigh every one-day event of the month. `enrolments` ranks the
 * year's events by the enrolments the dev space shows and fills them by
 * third.
 */
export type CalendarWeighting = 'none' | 'duration' | 'enrolments';

/** How strongly a band is filled: 3 is the category's full colour. */
export type BandWeight = 1 | 2 | 3;

export type CalendarEvent = CalendarEventInput & {
  fill: CalendarFill;
  weight: BandWeight;
  /** "du 27 au 30 oct.", or "16 sept." for one day. */
  daysLabel: string;
  /** "du 27 au 30 octobre 2026 · 4 jours", or "mercredi 16 septembre 2026 · 1 jour". */
  daysLabelLong: string;
  /** Calendar days from today to the first day, for an upcoming event. */
  daysUntilStart: number | null;
};

/** An event on a day, and whether its band starts or ends there. */
export type CalendarRun = { id: string; startsRun: boolean; endsRun: boolean };

export type CalendarCell = {
  day: DateKey;
  dayOfMonth: number;
  weekend: boolean;
  today: boolean;
  /** The event painted on the day: the one `CalendarPaint` gives it to. */
  painted: CalendarRun | null;
  /**
   * The longer event the painted one is laid on, its band running on under it.
   * Only under `shortest`.
   */
  under: CalendarRun | null;
  /** Every event on the day, the painted one first. */
  eventIds: string[];
  /**
   * The events of the day that only a dot stands for: every other one under
   * `longest`, under `shortest` the ones no day of the grid is given to.
   */
  dots: string[];
  /** Shown only on a day no event is painted on, as in the mockup. */
  off: (OffDay & { startsRun: boolean; endsRun: boolean }) | null;
};

export type CalendarMonth = {
  /** `YYYY-MM`. */
  key: string;
  /** "août". */
  name: string;
  year: number;
  /** Empty slots before the 1st, Monday first. */
  leadingBlanks: number;
  cells: CalendarCell[];
  isCurrent: boolean;
  /** Events of the school year starting this month. */
  eventCount: number;
};

export type CalendarListGroup = {
  key: string;
  name: string;
  year: number;
  /** The day the event starts, as the row's date column reads it: 16, "mer.". */
  events: { id: string; dayOfMonth: number; weekday: string }[];
};

/** What the off-day shading can say for this year. */
export type OffDaysCoverage =
  /** No département: no off days at all. */
  | 'none'
  /** Public holidays and school holidays. */
  | 'known'
  /** Public holidays only: the ministry has not published this year yet. */
  | 'publicOnly';

export type CampusCalendar = {
  schoolYear: string;
  months: CalendarMonth[];
  list: CalendarListGroup[];
  events: Record<string, CalendarEvent>;
  legend: {
    categories: EventCategoryTag[];
    uncategorized: boolean;
    offDays: OffDaysCoverage;
  };
  /** No event of the school year: the page says so instead of a bare grid. */
  empty: boolean;
};

const MOIS_COURTS = [
  '',
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
] as const;

const JOURS = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
] as const;

const JOURS_COURTS = [
  'lun.',
  'mar.',
  'mer.',
  'jeu.',
  'ven.',
  'sam.',
  'dim.',
] as const;

/** Monday 0 ... Sunday 6, whatever the runtime's locale. */
const weekdayOf = (date: CalendarDate) => getDayOfWeek(date, 'fr-FR');

function daysLabel(first: DateKey, last: DateKey): string {
  const a = parseDate(first);
  const b = parseDate(last);
  if (first === last) return `${a.day} ${MOIS_COURTS[a.month]}`;
  return a.month === b.month && a.year === b.year
    ? `du ${a.day} au ${b.day} ${MOIS_COURTS[b.month]}`
    : `du ${a.day} ${MOIS_COURTS[a.month]} au ${b.day} ${MOIS_COURTS[b.month]}`;
}

/**
 * An event's first and last day on the campus clock. A Salesforce end before
 * the start would paint nothing, so it is read as a single day.
 */
export function eventDayKeys(
  date: Date,
  endDate: Date | null,
  timezone: string,
): { first: DateKey; last: DateKey } {
  const first = toDateKey(date, timezone);
  const last = toDateKey(endDate ?? date, timezone);
  return { first, last: last < first ? first : last };
}

/** The days an event runs, written out: « du 20 au 24 octobre 2026 », or
 *  « mercredi 16 septembre 2026 » for a single day. */
export function daysRangeLong(first: DateKey, last: DateKey): string {
  const a = parseDate(first);
  const b = parseDate(last);
  if (first === last) {
    return `${JOURS[weekdayOf(a)]} ${a.day} ${MOIS_FR[a.month]} ${a.year}`;
  }
  const from =
    a.year !== b.year
      ? `${a.day} ${MOIS_FR[a.month]} ${a.year}`
      : a.month !== b.month
        ? `${a.day} ${MOIS_FR[a.month]}`
        : `${a.day}`;
  return `du ${from} au ${b.day} ${MOIS_FR[b.month]} ${b.year}`;
}

/** How many days an event runs: « 5 jours ». */
export function daysLength(first: DateKey, last: DateKey): string {
  const count = daysBetween(first, last) + 1;
  return `${count} ${count > 1 ? 'jours' : 'jour'}`;
}

/** The calendar card's line, as the mockup writes it: « du 20 au 24 octobre
 *  2026 · 5 jours ». The « J-13 » beside it is a different shape, so the
 *  length needs no label there; the event's home, under a countdown written
 *  in days and hours, labels it « Durée : ». */
function daysLabelLong(first: DateKey, last: DateKey): string {
  return `${daysRangeLong(first, last)} · ${daysLength(first, last)}`;
}

/** The event a shared day goes to first; on a tie, the earlier start, then
 *  the name. */
function byPaintPriority(paint: CalendarPaint) {
  const sign = paint === 'longest' ? -1 : 1;
  return (a: CalendarEventInput, b: CalendarEventInput) =>
    sign * (daysBetween(a.first, a.last) - daysBetween(b.first, b.last)) ||
    a.first.localeCompare(b.first) ||
    a.name.localeCompare(b.name, 'fr');
}

/** A band longer than this many days is a long one under `duration`. */
const LONG_BAND_DAYS = 7;

/**
 * How strongly each event is filled. Under `enrolments` the thirds are cut on
 * the rank, not on the share of the largest: one cohort of 200 beside a median
 * of 23 would leave every other event in the lightest third.
 */
function weigher(
  weighting: CalendarWeighting,
  events: readonly CalendarEventInput[],
): (e: CalendarEventInput) => BandWeight {
  if (weighting === 'duration') {
    return (e) => (daysBetween(e.first, e.last) + 1 > LONG_BAND_DAYS ? 1 : 3);
  }
  if (weighting === 'enrolments' && events.length) {
    const counts = events.map((e) => e.shownEnrolments).sort((a, b) => a - b);
    const low = counts[Math.floor(counts.length / 3)];
    const high = counts[Math.floor((counts.length * 2) / 3)];
    return (e) =>
      e.shownEnrolments >= high ? 3 : e.shownEnrolments >= low ? 2 : 1;
  }
  return () => 3;
}

/** The month a year's grid opens on: August. */
const GRID_FIRST_MONTH = 8;

/**
 * The first and last day of a school year's grid, 1 August to 31 July, for
 * the grid and for the query that fills it.
 */
export function calendarDays(schoolYear: string): {
  first: DateKey;
  last: DateKey;
} {
  const start = new CalendarDate(
    Number(schoolYear.slice(0, 4)),
    GRID_FIRST_MONTH,
    1,
  );
  return {
    first: start.toString(),
    last: start.add({ years: 1 }).subtract({ days: 1 }).toString(),
  };
}

/**
 * The year whose grid holds `day`, as a school-year label: the calendar a
 * person lands on, so today is always on it.
 *
 * Not `schoolYearOf`, on one day a year. Jump's school year turns on 31 July,
 * and a grid is made of whole months, August to July, so 31 July sits in the
 * July closing the year before. On that day `schoolYearOf` already names the
 * new year, whose grid starts the next morning.
 */
export function calendarYearOf(day: DateKey): string {
  const { year, month } = parseDate(day);
  const startYear = month >= GRID_FIRST_MONTH ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}

/**
 * The year whose calendar lists an event: the one holding its first day on the
 * campus clock, as `buildCampusCalendar` lists it. Not the event's
 * `schoolYearOf` label, which names the next year for an event starting on
 * 31 July.
 */
export function calendarYearOfEvent(date: Date, timezone: string): string {
  return calendarYearOf(eventDayKeys(date, null, timezone).first);
}

/**
 * Lay out a campus's school year, as its twelve months from August to July.
 *
 * The grid paints every event day that falls in those months, an event that
 * starts before them or ends after them included. The list and the month
 * counts hold the events that start in them, so an event is listed once, in
 * the calendar its first day is painted on. That is the school year it belongs
 * to on every day but 31 July (`calendarYearOf`): an event starting then is
 * listed in the July that day sits in.
 */
export function buildCampusCalendar(input: {
  schoolYear: string;
  today: DateKey;
  departement: string | null;
  events: readonly CalendarEventInput[];
  paint?: CalendarPaint;
  weighting?: CalendarWeighting;
}): CampusCalendar {
  const { schoolYear, today, departement } = input;
  const { paint = 'longest', weighting = 'none' } = input;
  const days = calendarDays(schoolYear);
  const start = parseDate(days.first);

  const weightOf = weigher(weighting, input.events);
  const events: Record<string, CalendarEvent> = {};
  for (const e of input.events) {
    events[e.id] = {
      ...e,
      weight: weightOf(e),
      fill: e.category
        ? { color: e.category.color, ink: inkOn(e.category.color) }
        : null,
      daysLabel: daysLabel(e.first, e.last),
      daysLabelLong: daysLabelLong(e.first, e.last),
      daysUntilStart:
        e.status === 'upcoming' ? daysBetween(today, e.first) : null,
    };
  }
  const ofYear = input.events
    .filter((e) => days.first <= e.first && e.first <= days.last)
    .sort(
      (a, b) =>
        a.first.localeCompare(b.first) || a.name.localeCompare(b.name, 'fr'),
    );
  const painting = [...input.events].sort(byPaintPriority(paint));
  const lengthOf = (e: CalendarEventInput) => daysBetween(e.first, e.last);
  const off = departement
    ? offDays(departement, days.first, days.last)
    : new Map<DateKey, OffDay>();

  const months: CalendarMonth[] = [];
  for (let m = 0; m < 12; m++) {
    const first = start.add({ months: m });
    const key = first.toString().slice(0, 7);
    const length = endOfMonth(first).day;
    const cells: CalendarCell[] = [];
    for (let d = 1; d <= length; d++) {
      const date = first.set({ day: d });
      const day = date.toString();
      const weekday = weekdayOf(date);
      const onDay = painting.filter((e) => e.first <= day && day <= e.last);
      // The band a shorter event is laid on: the next one that outlasts it,
      // never another of its own length, which no other day would show.
      const ground =
        paint === 'shortest'
          ? onDay.slice(1).find((e) => lengthOf(e) > lengthOf(onDay[0]))
          : undefined;
      cells.push({
        day,
        dayOfMonth: d,
        weekend: weekday >= 5,
        today: day === today,
        painted: onDay[0]
          ? { id: onDay[0].id, startsRun: false, endsRun: false }
          : null,
        under: ground
          ? { id: ground.id, startsRun: false, endsRun: false }
          : null,
        eventIds: onDay.map((e) => e.id),
        dots: onDay.slice(1).map((e) => e.id),
        off: null,
      });
    }
    // A band breaks where its run does, and at each week's and month's edge:
    // the grid wraps on Sunday, so a band never crosses a line. It runs on
    // under an event laid on it, so that day does not break it.
    const shows = (c: CalendarCell | undefined, id: string) =>
      c?.painted?.id === id || c?.under?.id === id;
    cells.forEach((cell, i) => {
      const prev = cells[i - 1];
      const next = cells[i + 1];
      const opensRow = i === 0 || weekdayOf(parseDate(cell.day)) === 0;
      const closesRow =
        i === cells.length - 1 || weekdayOf(parseDate(cell.day)) === 6;
      for (const run of [cell.painted, cell.under]) {
        if (!run) continue;
        run.startsRun = opensRow || !shows(prev, run.id);
        run.endsRun = closesRow || !shows(next, run.id);
      }
      if (cell.painted) return;
      const offDay = off.get(cell.day);
      if (!offDay) return;
      const offRun = (c: CalendarCell | undefined) =>
        !!c && !c.painted && off.has(c.day);
      cell.off = {
        ...offDay,
        startsRun: opensRow || !offRun(prev),
        endsRun: closesRow || !offRun(next),
      };
    });
    months.push({
      key,
      name: MOIS_FR[first.month],
      year: first.year,
      leadingBlanks: weekdayOf(first),
      cells,
      isCurrent: today.slice(0, 7) === key,
      eventCount: ofYear.filter((e) => e.first.slice(0, 7) === key).length,
    });
  }

  // Under `shortest` a dot is only an event no day is given to: one held on
  // the very days of another, or a long one whose every day a shorter one
  // takes. Every other event is opened from a day of its own.
  if (paint === 'shortest') {
    const cells = months.flatMap((m) => m.cells);
    const given = new Set(cells.map((c) => c.painted?.id));
    for (const cell of cells) {
      cell.dots = cell.dots.filter((id) => !given.has(id));
    }
  }

  const list: CalendarListGroup[] = [];
  for (const e of ofYear) {
    const date = parseDate(e.first);
    const key = e.first.slice(0, 7);
    let group = list.at(-1);
    if (group?.key !== key) {
      group = { key, name: MOIS_FR[date.month], year: date.year, events: [] };
      list.push(group);
    }
    group.events.push({
      id: e.id,
      dayOfMonth: date.day,
      weekday: JOURS_COURTS[weekdayOf(date)],
    });
  }

  const categories = new Map<string, EventCategoryTag>();
  for (const e of input.events) {
    if (e.category) categories.set(e.category.key, e.category);
  }

  return {
    schoolYear,
    months,
    list,
    events,
    legend: {
      categories: [...categories.values()].sort((a, b) =>
        a.label.localeCompare(b.label, 'fr'),
      ),
      uncategorized: input.events.some((e) => !e.category),
      offDays: !departement
        ? 'none'
        : knowsSchoolHolidays(departement, schoolYear)
          ? 'known'
          : 'publicOnly',
    },
    empty: ofYear.length === 0,
  };
}
