import { effectiveStartMinutes, eventWindowEnd, minutesToHHMM } from './event';
import { daysBetween, fromWallClock, toDateKey } from './planningTime';

/**
 * Stable key of the recommendation question. It is the single most important
 * question, reusable across every feedback form, so the dev feedback page
 * promotes it to a roster column + filter + the lone chart. A form opts in
 * simply by giving its recommendation question this key; forms without it just
 * show the response/no-response roster. Single-sourced here rather than
 * re-typing the `'reco'` literal at each site.
 */
export const RECO_QUESTION_KEY = 'reco';

/**
 * Staff-facing heading for the recommendation chart on the dashboards (dev
 * feedback page, admin responses). Deliberately decoupled from the question's
 * own `prompt`: the actual wording is talent-phrased and editable per form, but
 * staff scanning the verdict want one stable heading that reads the same across
 * every form.
 */
export const RECO_VERDICT_LABEL = 'Recommandation';

/**
 * How long after an event's last day its talents are still asked what they
 * thought of it. The reminder is switched on per form (`dashboardNudge`), and
 * one form serves a whole year of Coding Clubs: without an end, leaving it on
 * would ask about a club from months ago.
 */
export const FEEDBACK_ASKED_DAYS = 14;

/**
 * How long after the talents are expected an event may be asked about. Its
 * stored date is midnight and a form left on is live all day: without this, a
 * talent would be asked what they thought of an afternoon club that morning,
 * or while checking in to it.
 */
export const FEEDBACK_ASKED_AFTER_MINUTES = 120;

/** What the rule below reads off an event, its days on its campus clock. */
export type FeedbackEvent = {
  date: Date;
  endDate: Date | null;
  startMinutes: number | null;
  timezone: string;
};

/**
 * The one event a talent may be asked about at `now`: the last to have started
 * among theirs, until `FEEDBACK_ASKED_DAYS` after its last day. An event still
 * to come never hides the one just lived, which is the case of every talent
 * who signed up to come back. Two events on one day are told apart by the hour
 * the talents are expected, which their stored date does not carry.
 *
 * One event, never a list: a talent who skipped three forms is asked about
 * the last event, not walked through the three. Within the window, when to ask
 * stays the staff's, through `dashboardNudge`. Nothing is read of who came:
 * the émargement is not always kept, and no absence is ever inferred.
 */
export function eventToAskAbout<T extends FeedbackEvent>(
  events: readonly T[],
  now: Date,
): T | null {
  return events
    .filter((event) => isAskable(event, now))
    .reduce<T | null>(
      (last, event) =>
        last && expectedAt(last) >= expectedAt(event) ? last : event,
      null,
    );
}

/** When the talents are expected on the event's first day. */
function expectedAt({ date, startMinutes, timezone }: FeedbackEvent): Date {
  return fromWallClock(
    toDateKey(date, timezone),
    minutesToHHMM(effectiveStartMinutes(startMinutes)),
    timezone,
  );
}

function isAskable(event: FeedbackEvent, now: Date): boolean {
  const { timezone } = event;
  const askedFrom =
    expectedAt(event).getTime() + FEEDBACK_ASKED_AFTER_MINUTES * 60_000;
  if (now.getTime() < askedFrom) return false;
  const lastDay = toDateKey(
    eventWindowEnd(event.date, event.endDate),
    timezone,
  );
  return daysBetween(lastDay, toDateKey(now, timezone)) <= FEEDBACK_ASKED_DAYS;
}

/** A form the talent's duck invites them to answer (#566). */
export type FeedbackInvitation = {
  /** The event it is about, as talents read it. */
  eventName: string;
  /** The form's page. */
  href: string;
};

/** What a page invalidates once the talent has answered, so nothing asks again. */
export const FEEDBACK_INVITATION_KEY = 'talent:feedback-invitation';
