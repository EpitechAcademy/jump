import type { PageServerLoad } from './$types';
import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import {
  getCampusId,
  getCampusTimezone,
  getReaderTimezone,
  scopedPrisma,
} from '#lib/server/db/scoped.ts';
import { loadCampusCalendar } from '#lib/server/services/campusCalendar.ts';
import { calendarYearOf } from '#lib/domain/campusCalendar.ts';
import { clockAt, toDateKey } from '#lib/domain/planningTime.ts';
import { isSchoolYearLabel } from '#lib/domain/schoolYear.ts';
import { firstNameOf } from '#lib/domain/profile.ts';
import { greetingFor } from '#lib/domain/devVoice.ts';
import {
  CALENDAR_PROTOTYPES,
  isCalendarPrototype,
} from '#lib/domain/calendarPrototypes.ts';

/**
 * The dev space opens on its campus's calendar: every event of a school year,
 * the days without school greyed. The year is the page's address
 * (`?year=2026-2027`), the one whose grid holds today when there is none,
 * because it is what this page is about, as an event is what an event page is
 * about.
 *
 * It also greets whoever opens it. The greeting speaks of the reader's day
 * (« Encore là ? », « Bonne semaine »), so its hour and weekday are the
 * reader's, a recruiter on a trip included; « C'est le jour J » speaks of the
 * campus's, so today stays the campus's day. Both are read here, so the
 * server render and the page agree on the line.
 */
export const load: PageServerLoad = async ({ locals, url, cookies }) => {
  if (!locals.user) {
    throw error(401, 'Authentification requise');
  }

  const timezone = getCampusTimezone(locals);
  const asked = url.searchParams.get('year');
  if (asked !== null && !isSchoolYearLabel(asked)) {
    throw redirect(303, resolve('staff/dev'));
  }
  const now = new Date();
  const today = toDateKey(now, timezone);
  const schoolYear = asked ?? calendarYearOf(today);

  // PROTOTYPE: `?proto=` lays the year out as one of the candidate calendars.
  const askedProto = url.searchParams.get('proto');
  const proto = isCalendarPrototype(askedProto) ? askedProto : null;

  const calendar = await loadCampusCalendar(scopedPrisma(getCampusId(locals)), {
    timezone,
    departement: locals.staffProfile?.campus?.departement ?? null,
    schoolYear,
    paint: proto ? CALENDAR_PROTOTYPES[proto].paint : undefined,
    weighting: proto ? CALENDAR_PROTOTYPES[proto].weighting : undefined,
  });
  const { hour, weekday } = clockAt(now, getReaderTimezone(cookies, timezone));

  return {
    calendar,
    proto,
    greeting: greetingFor({
      hour,
      weekday,
      firstName: firstNameOf(locals.user.name),
      // Only the year on screen is loaded: jour J is seen from the year the
      // page opens on, the one holding today.
      startsToday: Object.values(calendar.events).some(
        (e) => e.first === today,
      ),
    }),
  };
};
