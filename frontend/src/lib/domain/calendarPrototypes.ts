import type { CalendarPaint } from './campusCalendar';

// ─── PROTOTYPE, not to ship ────────────────────────────────────────────────
//
// The candidate campus calendar, side by side with the one in production, so
// the PO and the team can judge it on the same events (`?proto=` on the dev
// space's landing page). It answers two complaints of 9 December 2026: knowing
// what a day holds costs a click, and a long event hides the ones held during
// it.
//
// It opens an event on a click of its day, describes it on hover, and gives a
// shared day to its shortest event. Two others were tried and dropped, which
// lightened a long band or filled each band by its enrolments: `DESIGN.md` has
// no such tint of a category's colour. Once kept, this becomes the calendar,
// and this file goes.

export const CALENDAR_PROTOTYPES = {
  survol: { label: 'Proposé', paint: 'shortest' },
} as const satisfies Record<string, { label: string; paint: CalendarPaint }>;

export type CalendarPrototype = keyof typeof CALENDAR_PROTOTYPES;

export const isCalendarPrototype = (
  value: string | null,
): value is CalendarPrototype => value !== null && value in CALENDAR_PROTOTYPES;
