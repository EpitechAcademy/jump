import type { Prisma } from '@prisma/client';
import type { EventLifecycleStatus } from './eventLifecycle';
import {
  eventCalendarDays,
  halfDayAt,
  type DateKey,
  type PresenceSlot,
} from './eventPresence';
import { toDateKey } from './planningTime';
import type { ShownPicture } from './pictures';

/**
 * How a workshop XP grant is addressed.
 *
 * ONE `XpGrant` per (talent, activity), set on every progress callback to the
 * points CTFd reports for that talent on that content, rather than appended per
 * validated step, so the talent's timeline carries one line instead of thirty
 * (several of them at "+0 XP"). `grantXp` upserts on `(source, sourceId)`, so a
 * replay writes the same value, and a step whose value an author changes in
 * CTFd reprices the grant in place at the talent's next report.
 *
 * The id is the activity slug and the talent, in that order, because the slug is
 * the stable natural key and is never renamed. It is the activity's and not its
 * host's because a host serves one content after another: keyed on the host, a
 * new content's progress replaced the previous one's XP. It is composed and
 * parsed here, and nowhere else: the XP timeline resolves an activity's label by
 * reading the slug back out of it.
 */

const SEPARATOR = ':';

export function workshopGrantSourceId(
  activitySlug: string,
  talentId: string,
): string {
  return `${activitySlug}${SEPARATOR}${talentId}`;
}

/** The slug back out of a `workshop` grant's `sourceId`, or null if it is malformed. */
export function workshopSlugFromSourceId(
  sourceId: string | null | undefined,
): string | null {
  if (!sourceId) return null;
  const slug = sourceId.split(SEPARATOR)[0];
  return slug ? slug : null;
}

/**
 * Where a cover picture lives once copied, and the URL a page asks for it at.
 *
 * Composed here and nowhere else, because the proxy route turns its two path
 * segments back into the key and the two directions must not drift.
 *
 * A key is minted by the write that copies the picture (`writeId`) and names
 * those bytes only: a later write that restates the same address keeps it, and
 * one that gives another address mints a new key. That is what lets the proxy
 * cache a picture forever, and what lets each key have exactly one party that
 * may delete it (`images/copy.ts`, `replacePictures`).
 */
export type WorkshopCoverKind = 'media' | 'poster' | 'mascot';

/**
 * Longest stored edge of each picture: the hero's picture slot for the visual
 * and its still, a small sprite for the mascot. Any proportion and any format
 * Jump can show are taken, an animation included (`copyRemoteImage`); the hero
 * lays out whatever it is given. Read by `write_workshop` and by the seed, which
 * stores its pictures the way the write would have.
 */
export const WORKSHOP_COVER_MAX_EDGE: Record<WorkshopCoverKind, number> = {
  media: 1280,
  poster: 1280,
  mascot: 512,
};

const COVER_PREFIX = 'workshops';

export function workshopCoverKey(
  activityId: string,
  kind: WorkshopCoverKind,
  writeId: string,
  extension: string,
): string {
  return `${COVER_PREFIX}/${activityId}/${kind}-${writeId}.${extension}`;
}

/** The key the proxy route's `[activityId]/[file]` segments name. */
export function workshopCoverKeyFromPath(
  activityId: string,
  file: string,
): string {
  return `${COVER_PREFIX}/${activityId}/${file}`;
}

export function workshopCoverUrl(key: string): string {
  return `/api/workshops/covers/${key.slice(COVER_PREFIX.length + 1)}`;
}

/**
 * Where the staff become supervisors of an instance: the plugin's page that
 * takes the instance's supervisor code (`plugins/workshop/staff.py`, `join`).
 * Its path is the plugin's, quoted here, so moving it there breaks the
 * catalogue's « Accéder au sujet ». It is the one address that fits every
 * visitor: someone signed in is sent on to the subject, a newcomer finds the
 * form, and someone whose session is gone is told there where to sign in.
 */
export function supervisorJoinUrl(baseUrl: string): string {
  return `${baseUrl}/supervisor/join`;
}

/**
 * Ceiling on an instance's supervisor code, there to bound what one call can
 * store, not to shape the code: the plugin sets none, and a code a person
 * types on `/supervisor/join` sits far below it.
 */
export const SUPERVISOR_CODE_MAX = 128;

/**
 * When an event offers one of its activities: the whole event (no day), one of
 * its campus days, or one half-day of that day. A stage de seconde gives some
 * mornings three subjects to choose from and the afternoon another one, which
 * is why a moment is finer than the event (#501).
 */
export type EventWorkshopMoment = {
  day: DateKey | null;
  slot: PresenceSlot | null;
};

/**
 * The moments an event has to offer an activity at, on its campus clock: every
 * day it spans, weekends included (a camp running over a Saturday offers
 * subjects on it, though émargement leaves it out), and its first day when it
 * only starts in the afternoon, which has no morning (its arrival time, read
 * as émargement reads it).
 */
export type EventMoments = {
  days: DateKey[];
  afternoonOnly: DateKey | null;
};

export function eventMoments(
  event: { date: Date; endDate: Date | null; startMinutes: number | null },
  timezone: string,
): EventMoments {
  return {
    days: eventCalendarDays(event, timezone),
    afternoonOnly:
      event.startMinutes !== null &&
      halfDayAt(event.startMinutes) === 'afternoon'
        ? toDateKey(event.date, timezone)
        : null,
  };
}

/**
 * Why an activity's moment falls on no moment of its event: a day the event
 * does not span, or the morning of a first day it only starts in the
 * afternoon. Null when it falls on one, which a moment with no day always
 * does. Shared by the write that refuses such a moment and by the read that
 * shows one stranded since (Salesforce moved the event's days, or its arrival
 * time moved), which `isOfferedNow` would never offer.
 */
export function momentOutsideEvent(
  moment: EventWorkshopMoment,
  event: EventMoments,
): 'day' | 'morning' | null {
  if (moment.day === null) return null;
  if (!event.days.includes(moment.day)) return 'day';
  if (moment.slot === 'morning' && moment.day === event.afternoonOnly)
    return 'morning';
  return null;
}

/** The campus wall clock a moment is read against. */
export type CampusClockReading = {
  /** The campus calendar day. */
  today: DateKey;
  /** Minutes since the campus's local midnight. */
  minutes: number;
};

/**
 * Whether an activity of a RUNNING event is offered at this moment of the
 * campus clock: always without a day, on its day only with one, and on that
 * day's half of it with a half-day (the afternoon starts at
 * `AFTERNOON_START_MINUTES`, as for émargement). Whether the event is running
 * is the caller's question, read on the same campus clock.
 */
export function isOfferedNow(
  moment: EventWorkshopMoment,
  clock: CampusClockReading,
): boolean {
  if (moment.day === null) return true;
  if (moment.day !== clock.today) return false;
  return moment.slot === null || moment.slot === halfDayAt(clock.minutes);
}

/**
 * Which activities a talent is offered, through which enrolment, and which of
 * them are offered right now.
 *
 * An activity is offered once the event offering it has STARTED (its first
 * campus day), and from then on for good: a Coding Club is designed never to
 * finish, and the students carry on at home in the evening and the days after.
 * Before that day it is neither shown nor enterable, so nobody starts a camp's
 * subject a week early. The one exception is a talent who has already walked
 * it: what they started stays theirs, even when the only enrolment still
 * offering it is for an event to come.
 *
 * `today` is narrower than "the event is running": the row must also be
 * offered now (`offeredNow`, which the caller reads off the activity's moment
 * and the enrolment, see `isOfferedNow`). An activity of a running event
 * offered at another moment stays in the list, enterable, and is simply not
 * the one the hero puts forward.
 *
 * An activity offered by several of a talent's enrolments resolves to ONE
 * offering: the event running today when there is one (that is the one the
 * day's hero is about, and among those the one offering it now), otherwise the
 * most recent that has started, and only failing both a future one the talent
 * is already walking it through. The chosen enrolment is what a first entry
 * pins its event and campus on, so two events of the same day and phase are
 * told apart by id rather than left to whatever order the rows arrived in.
 *
 * Rows come from two sources: the activities an event links, and the subjects
 * « en autonomie » (`selfGuidedOfferingRows`, #584). An event's own link
 * outranks a self-guided row at the same phase, so a subject that is both is
 * read as the event's. Each row lands in one of three places: `today` (the
 * event's own subject of the moment, for the hero), `selfGuidedNow` (a
 * self-guided subject open now, for the hero's choice beside it), or neither.
 *
 * Ordered newest event first, then by the event's own order, which is the order
 * a talent reads them in. Two events of the same day are kept apart, by id, so
 * the list reads the same on every load.
 *
 * Pure: the caller computes each event's status in its campus timezone.
 */
export function selectWorkshopOfferings<
  T extends {
    activityId: string;
    eventId: string;
    eventDate: Date;
    position: number;
    status: EventLifecycleStatus;
    offeredNow: boolean;
    selfGuided: boolean;
  },
>(
  rows: readonly T[],
  startedActivityIds: ReadonlySet<string>,
): (T & { today: boolean; selfGuidedNow: boolean })[] {
  const chosen = new Map<string, T>();
  for (const row of rows) {
    if (row.status === 'upcoming' && !startedActivityIds.has(row.activityId))
      continue;
    const current = chosen.get(row.activityId);
    if (!current || outranks(row, current)) chosen.set(row.activityId, row);
  }
  return [...chosen.values()]
    .map((row) => ({
      ...row,
      today: !row.selfGuided && row.status === 'ongoing' && row.offeredNow,
      selfGuidedNow:
        row.selfGuided && row.status === 'ongoing' && row.offeredNow,
    }))
    .sort(
      (a, b) =>
        b.eventDate.getTime() - a.eventDate.getTime() ||
        a.eventId.localeCompare(b.eventId) ||
        a.position - b.position,
    );
}

/**
 * Today's event over any other, then one that has run over one still to come
 * (which only survives at all for a talent who already started the activity),
 * then an event's own link over a self-guided row, then the one offering it
 * now, then the most recent, then the lower id.
 */
const PHASE_RANK: Record<EventLifecycleStatus, number> = {
  ongoing: 2,
  past: 1,
  upcoming: 0,
};

type Ranked = {
  eventId: string;
  eventDate: Date;
  status: EventLifecycleStatus;
  offeredNow: boolean;
  selfGuided: boolean;
};

function outranks(a: Ranked, b: Ranked): boolean {
  const byPhase = PHASE_RANK[a.status] - PHASE_RANK[b.status];
  if (byPhase !== 0) return byPhase > 0;
  if (a.selfGuided !== b.selfGuided) return !a.selfGuided;
  if (a.offeredNow !== b.offeredNow) return a.offeredNow;
  const byDate = a.eventDate.getTime() - b.eventDate.getTime();
  if (byDate !== 0) return byDate > 0;
  return a.eventId < b.eventId;
}

/**
 * The rows through which the subjects « en autonomie » are offered (#584), for
 * `selectWorkshopOfferings`.
 *
 * - Through every event offering the talent a subject of its own AT THIS
 *   MOMENT (one of `ownRows` running and `offeredNow`, which already holds the
 *   enrolment to one the dev space shows). The subjects are a fallback for
 *   whoever already did the day's one, not a catalogue open for the whole
 *   event: when the event offers no subject now, something else is on its
 *   programme (a visit, a talk, lunch), and there is no « j'ai déjà fait ce
 *   sujet » to say. So the list opens with the event's subject of the moment
 *   and closes with it.
 * - Through the event a talent's walk is pinned to, for a subject they already
 *   started, while they are still enrolled there: what they started stays
 *   theirs to carry on, as for an event's own subject.
 *
 * `ownRows` are every activity the talent's events link, whatever subject the
 * caller is resolving, since whether an event has a subject now does not
 * depend on which one is asked for. Each self-guided subject sits after the
 * event's own ones, in the order given.
 *
 * Pure: the caller computes each event's status in its campus timezone.
 */
export function selfGuidedOfferingRows<A extends { id: string }>({
  ownRows,
  activities,
  started,
}: {
  /** The activities the talent's events link, as `selectWorkshopOfferings` reads them. */
  ownRows: readonly {
    eventId: string;
    campusId: string;
    eventDate: Date;
    status: EventLifecycleStatus;
    offeredNow: boolean;
  }[];
  /** The self-guided subjects, in the order they are read. */
  activities: readonly A[];
  /** The talent's walks on them, each with the event it is pinned to. */
  started: readonly {
    activityId: string;
    eventId: string;
    campusId: string;
    eventDate: Date;
    status: EventLifecycleStatus;
  }[];
}) {
  const row = (
    activity: A,
    index: number,
    via: {
      eventId: string;
      campusId: string;
      eventDate: Date;
      status: EventLifecycleStatus;
    },
    offeredNow: boolean,
  ) => ({
    activityId: activity.id,
    eventId: via.eventId,
    campusId: via.campusId,
    eventDate: via.eventDate,
    status: via.status,
    position: SELF_GUIDED_POSITION + index,
    offeredNow,
    selfGuided: true,
    slot: null,
    labelOverride: null,
    activity,
  });

  // One anchor per event, however many of its subjects are on now.
  const anchors = new Map(
    ownRows
      .filter((own) => own.status === 'ongoing' && own.offeredNow)
      .map((own) => [own.eventId, own]),
  );
  return [
    ...[...anchors.values()].flatMap((anchor) =>
      activities.map((activity, index) => row(activity, index, anchor, true)),
    ),
    ...started.flatMap((walk) => {
      const index = activities.findIndex((a) => a.id === walk.activityId);
      // Open now only while its event offers a subject: at another moment it
      // waits among the other activities, as the event's own subject does.
      return index < 0
        ? []
        : [row(activities[index]!, index, walk, anchors.has(walk.eventId))];
    }),
  ];
}

/** Past any position an event gives its own activities. */
const SELF_GUIDED_POSITION = 1_000_000;

/**
 * What the talent dashboard renders of the activities: the view a page reads,
 * built server-side by `listTalentWorkshops`.
 */
export type WorkshopCoverImage = ShownPicture;

export type WorkshopActivity = {
  slug: string;
  /**
   * The event it is offered through (`selectWorkshopOfferings`), so the hero
   * can show an event's subjects of the moment under that event's name. For a
   * subject « en autonomie », the running event a first entry pins its XP to.
   */
  eventId: string;
  /**
   * The half-day that event offers it on, null for a whole day or the whole
   * event: the hero says « ce matin » to a choice made for the morning.
   */
  slot: PresenceSlot | null;
  /** What the talent reads: the event's own wording when it set one. */
  label: string;
  solvedSteps: number;
  totalSteps: number;
  /** Null until the talent has entered once. */
  startedAt: Date | null;
  /**
   * How the activity presents itself, authored over the API. Every part is
   * optional: with none, the activity stands on its label.
   */
  cover: {
    tagline: string | null;
    media: WorkshopCoverImage | null;
    poster: WorkshopCoverImage | null;
    mascot: WorkshopCoverImage | null;
  };
};

/**
 * Whether the talent has walked an activity to its end. An activity whose step
 * count CTFd has not reported yet (`totalSteps` 0) is never finished: nothing
 * says there is no step left.
 */
export function isActivityFinished(
  activity: Pick<WorkshopActivity, 'solvedSteps' | 'totalSteps'>,
): boolean {
  return activity.totalSteps > 0 && activity.solvedSteps >= activity.totalSteps;
}

/**
 * {@link isActivityFinished} as a `Workshop_Participation` where, for a query
 * that counts finished activities (a badge rule, #448). A where cannot compare
 * two columns by itself, so the caller hands in its client's reference to
 * `totalSteps` (`tx.workshop_Participation.fields.totalSteps`).
 */
export function finishedActivityWhere(
  totalSteps: Prisma.FieldRef<'Workshop_Participation', 'Int'>,
): Prisma.Workshop_ParticipationWhereInput {
  return { totalSteps: { gt: 0 }, solvedSteps: { gte: totalSteps } };
}

/**
 * The activities on a talent's journey: what their events offer, and the
 * subjects « en autonomie » they started. One never started is a way out on
 * an event day, not something left to do, so it is neither counted nor drawn
 * in « Mon parcours ». Read by the home's count and by the parcours alike.
 */
export function journeyActivities(
  workshops: TalentWorkshops,
): WorkshopActivity[] {
  return [
    ...workshops.today,
    ...workshops.activities,
    ...workshops.selfGuided.filter((activity) => activity.startedAt),
  ];
}

/**
 * How many activities a talent still has to walk: the count the home shows
 * beside its way into « Mon parcours », where each one sits under the event
 * that offers it (`buildParcours`).
 */
export function activitiesToDoCount(
  activities: readonly WorkshopActivity[],
): number {
  return activities.filter((activity) => !isActivityFinished(activity)).length;
}

export type TalentWorkshops = {
  /**
   * The activities offered right now by the events running today, through an
   * enrolment the dev space shows, for the dashboard's hero. Empty on any day
   * none of the talent's events offering one is running, and at any moment of
   * it none is offered at (`isOfferedNow`).
   */
  today: WorkshopActivity[];
  /**
   * The subjects « en autonomie » open now, through an event offering a
   * subject of its own at this moment (`selfGuidedOfferingRows`), started or
   * not: the choice the hero offers beside the day's subject. Empty whenever
   * `today` is.
   */
  selfGuided: WorkshopActivity[];
  /**
   * Every other activity the talent has been offered, newest event first,
   * self-guided ones they started included. The three lists never share one.
   */
  activities: WorkshopActivity[];
};
