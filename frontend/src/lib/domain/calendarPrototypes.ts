import type { CalendarPaint, CalendarWeighting } from './campusCalendar';

// ─── PROTOTYPE, not to ship ────────────────────────────────────────────────
//
// Three candidate campus calendars, side by side with the one in production,
// so the PO and the team can judge them on the same events (`?proto=` on the
// dev space's landing page). They answer two complaints of 9 December 2026:
// knowing what a day holds costs a click, and a long event hides the ones held
// during it.
//
// All three open an event on a click of its day and describe it on hover, and
// give a shared day to its shortest event. They differ in how strongly a band
// is filled. The one that is kept becomes the calendar, and this file goes.

export const CALENDAR_PROTOTYPES = {
  survol: { label: 'Survol', paint: 'shortest', weighting: 'none' },
  duree: { label: 'Longs allégés', paint: 'shortest', weighting: 'duration' },
  inscrits: {
    label: 'Poids inscrits',
    paint: 'shortest',
    weighting: 'enrolments',
  },
} as const satisfies Record<
  string,
  { label: string; paint: CalendarPaint; weighting: CalendarWeighting }
>;

export type CalendarPrototype = keyof typeof CALENDAR_PROTOTYPES;

export const isCalendarPrototype = (
  value: string | null,
): value is CalendarPrototype => value !== null && value in CALENDAR_PROTOTYPES;
