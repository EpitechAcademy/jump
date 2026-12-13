/**
 * The CTFd activities: which ones a talent may enter, and what CTFd says they
 * have done.
 *
 * Two directions, and they never cross. Jump decides who may enter and mints a
 * ticket for it (`workshops/ticket.ts`); CTFd reports progress back over a signed
 * callback, and this file turns that report into one XP grant per activity, the
 * content a host serves and not the host itself. Nothing here polls
 * CTFd: a talent's progress arrives, it is never asked for. How an activity is
 * presented (its tagline and pictures) is not CTFd's either: it is authored over
 * the API (`write_workshop`) and only read here.
 *
 * Which activities a talent is offered is ONE rule, `selectWorkshopOfferings`,
 * fed with what their events offer and with the subjects « en autonomie »
 * (`selfGuidedOfferingRows`, #584), and both readers go through `offeredWorkshops`: the dashboard that shows them
 * and the entry action that lets a talent in. A rule the page applied and the
 * entry did not would be a hidden activity one hand-made POST away.
 */

import { prisma } from '#lib/server/db.ts';
import type { Prisma } from '@prisma/client';
import {
  isOfferedNow,
  selectWorkshopOfferings,
  selfGuidedOfferingRows,
  workshopCoverUrl,
  type CampusClockReading,
  workshopGrantSourceId,
  type TalentWorkshops,
  type WorkshopActivity,
  type WorkshopCoverKind,
} from '#lib/domain/workshops.ts';
import {
  getEventStatus,
  getLifecycleBounds,
  type LifecycleBounds,
} from '#lib/domain/eventLifecycle.ts';
import { eventDisplayName } from '#lib/domain/event.ts';
import { shownEventWhere } from '#lib/domain/eventReadiness.ts';
import { dbDateToKey } from '#lib/domain/eventPresence.ts';
import { clockAt, toDateKey } from '#lib/domain/planningTime.ts';
import { formatDateFr } from '#lib/utils.ts';
import {
  workshopSessionLabel,
  type WorkshopSession,
} from '#lib/server/workshops/ticket.ts';
import { grantXp } from './xpService';
import { awardDueBadges } from './badgeAwards';

export type WorkshopEntry = {
  activityId: string;
  /** The content the ticket names, so the host can refuse another one. */
  activitySlug: string;
  /** The host, which the ticket's audience names. */
  instanceSlug: string;
  baseUrl: string;
  /** The enrolment that authorised the entry, pinned on first entry only. */
  eventId: string;
  campusId: string;
};

/** What an offering carries of its activity, whichever way it is offered. */
const OFFERED_ACTIVITY_SELECT = {
  id: true,
  slug: true,
  label: true,
  tagline: true,
  instance: { select: { slug: true, baseUrl: true } },
} satisfies Prisma.Workshop_ActivitySelect;

/**
 * Every activity the talent is offered, once each, through the enrolment
 * `selectWorkshopOfferings` resolves it to.
 *
 * Each event's status is read on its OWN campus clock, so "today" for a Réunion
 * event is Réunion's today, whatever the browser says, and so is the moment an
 * activity is offered at (`isOfferedNow`). An activity is offered NOW only
 * through an enrolment the dev space shows (`shownInDevSpace`), the rule that
 * says who is at an event (#491): a withdrawn talent is not offered the day's
 * subjects. The list itself still reads every enrolment, so what a talent
 * started stays theirs to carry on, but only on events an admin activated
 * (`shownEventWhere`, #516): a talent is shown no other event, so an activity
 * offered through one waits for its activation, and leaves with a
 * deactivation, the XP it earned staying in the ledger.
 *
 * Only the events that offer an activity are read: they are the ones whose own
 * links make rows, and the ones whose subject of the moment opens the subjects
 * « en autonomie » (`selfGuidedOfferingRows`), which are read beside them with
 * the walks the talent already began on one. Their links are read whole even
 * when the entry asks for one `slug`, and filtered after: whether an event has
 * a subject now does not depend on which one is asked for.
 */
async function offeredWorkshops(talentId: string, now: Date, slug?: string) {
  const selfGuidedWhere: Prisma.Workshop_ActivityWhereInput = {
    enabled: true,
    selfGuided: true,
    ...(slug ? { slug } : {}),
  };

  const [enrolments, started, selfGuided, selfGuidedWalks] = await Promise.all([
    prisma.participation.findMany({
      where: {
        talentId,
        event: {
          ...shownEventWhere,
          workshops: { some: { activity: { enabled: true } } },
        },
      },
      select: {
        eventId: true,
        campusId: true,
        shownInDevSpace: true,
        event: {
          select: {
            date: true,
            endDate: true,
            campus: { select: { timezone: true } },
            workshops: {
              where: { activity: { enabled: true } },
              select: {
                position: true,
                labelOverride: true,
                day: true,
                slot: true,
                activity: { select: OFFERED_ACTIVITY_SELECT },
              },
            },
          },
        },
      },
    }),
    prisma.workshop_Participation.findMany({
      where: { talentId },
      select: { activityId: true },
    }),
    prisma.workshop_Activity.findMany({
      where: selfGuidedWhere,
      orderBy: [{ label: 'asc' }, { slug: 'asc' }],
      select: OFFERED_ACTIVITY_SELECT,
    }),
    prisma.workshop_Participation.findMany({
      where: {
        talentId,
        activity: selfGuidedWhere,
        // Through the pinned event only while the talent is still enrolled
        // there, as an event's own activity is offered through `enrolments`:
        // a full sync that deletes the enrolment closes both alike.
        event: { ...shownEventWhere, participations: { some: { talentId } } },
      },
      select: {
        activityId: true,
        eventId: true,
        campusId: true,
        event: {
          select: {
            date: true,
            endDate: true,
            campus: { select: { timezone: true } },
          },
        },
      },
    }),
  ]);

  const boundsByTimezone = new Map<string, LifecycleBounds>();
  const statusOf = (event: {
    date: Date;
    endDate: Date | null;
    campus: { timezone: string };
  }) => {
    const timezone = event.campus.timezone;
    let bounds = boundsByTimezone.get(timezone);
    if (!bounds) {
      bounds = getLifecycleBounds(timezone, now);
      boundsByTimezone.set(timezone, bounds);
    }
    return getEventStatus(event, bounds);
  };

  const clockByTimezone = new Map<string, CampusClockReading>();
  const clockFor = (timezone: string) => {
    let clock = clockByTimezone.get(timezone);
    if (!clock) {
      const { hour, minute } = clockAt(now, timezone);
      clock = { today: toDateKey(now, timezone), minutes: hour * 60 + minute };
      clockByTimezone.set(timezone, clock);
    }
    return clock;
  };

  const eventRows = enrolments.flatMap((enrolment) => {
    const { event } = enrolment;
    const status = statusOf(event);
    return event.workshops.map((link) => ({
      activityId: link.activity.id,
      eventDate: event.date,
      position: link.position,
      status,
      offeredNow:
        enrolment.shownInDevSpace &&
        isOfferedNow(
          {
            day: link.day === null ? null : dbDateToKey(link.day),
            slot: link.slot,
          },
          clockFor(event.campus.timezone),
        ),
      selfGuided: false,
      eventId: enrolment.eventId,
      slot: link.slot,
      campusId: enrolment.campusId,
      labelOverride: link.labelOverride,
      activity: link.activity,
    }));
  });

  const selfGuidedRows = selfGuidedOfferingRows({
    ownRows: eventRows,
    activities: selfGuided,
    started: selfGuidedWalks.map((walk) => ({
      activityId: walk.activityId,
      eventId: walk.eventId,
      campusId: walk.campusId,
      eventDate: walk.event.date,
      status: statusOf(walk.event),
    })),
  });

  return selectWorkshopOfferings(
    [
      ...eventRows.filter((own) => !slug || own.activity.slug === slug),
      ...selfGuidedRows,
    ],
    new Set(started.map((row) => row.activityId)),
  );
}

/**
 * What the dashboard renders: today's hero, the subjects « en autonomie » open
 * now, and every other activity.
 */
export async function listTalentWorkshops(
  talentId: string,
  now: Date = new Date(),
): Promise<TalentWorkshops> {
  const offered = await offeredWorkshops(talentId, now);
  if (offered.length === 0)
    return { today: [], selfGuided: [], activities: [] };

  const activityIds = offered.map((o) => o.activityId);
  const [entries, images] = await Promise.all([
    prisma.workshop_Participation.findMany({
      where: { talentId, activityId: { in: activityIds } },
      select: {
        activityId: true,
        solvedSteps: true,
        totalSteps: true,
        firstEnteredAt: true,
      },
    }),
    prisma.workshop_CoverImage.findMany({
      where: { activityId: { in: activityIds } },
      select: {
        activityId: true,
        kind: true,
        key: true,
        stillKey: true,
        width: true,
        height: true,
      },
    }),
  ]);
  const entryByActivity = new Map(entries.map((e) => [e.activityId, e]));

  const toActivity = (o: (typeof offered)[number]): WorkshopActivity => {
    const entry = entryByActivity.get(o.activityId);
    const image = (kind: WorkshopCoverKind) => {
      const found = images.find(
        (i) => i.activityId === o.activityId && i.kind === kind,
      );
      return found
        ? {
            url: workshopCoverUrl(found.key),
            width: found.width,
            height: found.height,
            stillUrl: found.stillKey ? workshopCoverUrl(found.stillKey) : null,
          }
        : null;
    };
    return {
      slug: o.activity.slug,
      eventId: o.eventId,
      slot: o.slot,
      label: o.labelOverride ?? o.activity.label,
      solvedSteps: entry?.solvedSteps ?? 0,
      totalSteps: entry?.totalSteps ?? 0,
      startedAt: entry?.firstEnteredAt ?? null,
      cover: {
        tagline: o.activity.tagline,
        media: image('media'),
        poster: image('poster'),
        mascot: image('mascot'),
      },
    };
  };

  return {
    today: offered.filter((o) => o.today).map(toActivity),
    selfGuided: offered.filter((o) => o.selfGuidedNow).map(toActivity),
    activities: offered
      .filter((o) => !o.today && !o.selfGuidedNow)
      .map(toActivity),
  };
}

/**
 * Whether this talent may enter this activity, and on whose enrolment.
 *
 * `null` is the refusal: no such activity, it is switched off, no enrolment of
 * this talent offers it, or the event offering it has not started yet. A
 * subject « en autonomie » resolves to the running event it is opened
 * through, which is what a first entry pins its XP to (#584, AC3).
 */
export async function resolveWorkshopEntry(
  talentId: string,
  slug: string,
  now: Date = new Date(),
): Promise<WorkshopEntry | null> {
  const [match] = await offeredWorkshops(talentId, now, slug);
  if (!match) return null;
  return {
    activityId: match.activity.id,
    activitySlug: match.activity.slug,
    instanceSlug: match.activity.instance.slug,
    baseUrl: match.activity.instance.baseUrl,
    eventId: match.eventId,
    campusId: match.campusId,
  };
}

/**
 * Open or reopen the talent's participation, and answer with the session the
 * ticket names.
 *
 * The event and the campus are pinned on CREATION ONLY, so the talent's XP stay
 * attributed to where they started. They are taken off the enrolment that just
 * authorised the entry, which is exact: re-resolving the "closest" event here,
 * the way the minigame path has to, would replace a precise value with a
 * heuristic.
 *
 * The session is read off the PINNED event, never off `entry.eventId`: a talent
 * who comes back to an activity through a later event resolves to that later
 * enrolment, while their CTFd account stays in the session of the first one, and
 * their XP stays attributed to it. Naming the resolved event would tell the
 * plugin about a session the account will never be filed in. The campus is the
 * event's own, as it stands today, since it is what the staff filter by.
 */
export async function enterWorkshop(
  talentId: string,
  entry: WorkshopEntry,
): Promise<WorkshopSession> {
  const { event } = await prisma.workshop_Participation.upsert({
    where: {
      talentId_activityId: { talentId, activityId: entry.activityId },
    },
    create: {
      talentId,
      activityId: entry.activityId,
      eventId: entry.eventId,
      campusId: entry.campusId,
    },
    update: {},
    select: {
      event: {
        select: {
          id: true,
          titre: true,
          publicName: true,
          date: true,
          campus: { select: { id: true, name: true, timezone: true } },
        },
      },
    },
  });
  return {
    id: event.id,
    label: workshopSessionLabel(
      eventDisplayName(event),
      formatDateFr(event.date, event.campus.timezone),
    ),
    campusId: event.campus.id,
    campusLabel: event.campus.name,
  };
}

export type WorkshopCallbackPayload = {
  /** The host that sent it. */
  instanceSlug: string;
  /** The content it serves, which is what the progress belongs to. */
  contentSlug: string;
  talentId: string;
  solvedSteps: number;
  totalSteps: number;
  isComplete: boolean;
  /**
   * What CTFd paid this talent on the content: the value of every visible step
   * they solved, optional ones included. One point is one XP.
   */
  points: number;
};

/**
 * Record what CTFd reports, and set the one grant that describes it.
 *
 * The grant is `points`, as CTFd counts them: Jump does no arithmetic on it, so
 * the XP a talent reads here are the points the step showed them there. The
 * report is a recount, so a value an author changes in CTFd reprices the grant
 * at the talent's next report, downwards too. `isComplete` and the step counts
 * are progress to display, never scored on.
 *
 * The progress is filed under the CONTENT the host reports, and only when that
 * content is an activity this very host serves: a report naming an activity
 * that lives on another host is a host misconfigured on one side or the other,
 * and crediting it would pay one content's progress into another's grant.
 *
 * An unknown or mismatched activity, or an unknown participation, returns
 * rather than failing, the shape `minigameService.applyCallback` uses: the
 * sender is an outbox with a backoff, so a refusal it cannot act on would simply
 * be retried forever. The first two are configuration a person has to fix, so
 * they are logged; the third is a talent nobody let in, which is not.
 */
export async function applyWorkshopProgress(
  payload: WorkshopCallbackPayload,
): Promise<void> {
  const activity = await prisma.workshop_Activity.findUnique({
    where: { slug: payload.contentSlug },
    select: { id: true, slug: true, instance: { select: { slug: true } } },
  });
  if (!activity || activity.instance.slug !== payload.instanceSlug) {
    console.warn(
      `[workshops] progress from host "${payload.instanceSlug}" for content "${payload.contentSlug}" ignored: ${
        activity
          ? `that activity is served by "${activity.instance.slug}"`
          : 'no activity has that slug'
      }`,
    );
    return;
  }

  const key = {
    talentId_activityId: {
      talentId: payload.talentId,
      activityId: activity.id,
    },
  };
  const participation = await prisma.workshop_Participation.findUnique({
    where: key,
    select: { campusId: true, eventId: true },
  });
  if (!participation) return;

  // No celebration state is written here: what the dashboard owes is derived
  // from this grant (see `getUnseenWorkshopReward`), which is what makes a
  // replayed or concurrent callback harmless rather than counted twice.
  await prisma.$transaction(async (tx) => {
    await grantXp(tx, {
      talentId: payload.talentId,
      source: 'workshop',
      sourceId: workshopGrantSourceId(activity.slug, payload.talentId),
      amount: payload.points,
      campusId: participation.campusId,
      // The event the participation is pinned to, whose activity this is.
      eventId: participation.eventId,
    });

    await tx.workshop_Participation.update({
      where: key,
      data: {
        solvedSteps: payload.solvedSteps,
        totalSteps: payload.totalSteps,
      },
    });

    // A badge this step earns arrives with it (#448).
    await awardDueBadges(tx, {
      now: new Date(),
      talentIds: [payload.talentId],
      counters: ['xp', 'finishedActivities'],
    });
  });
}

/**
 * The float the dashboard owes this talent, or null when it owes none.
 *
 * `xp` is what it announces; `upTo` is what it acknowledges once shown, one
 * grant amount per activity, so XP arriving while the animation plays are not
 * acknowledged with it.
 */
export type WorkshopReward = {
  xp: number;
  upTo: { activityId: string; amount: number }[];
};

/**
 * Each activity owes its grant minus the amount already celebrated, read off
 * the same ledger `Talent.xp` sums, so the toast can never announce more than
 * the profile gained. A grant that fell below what was shown owes nothing until
 * it climbs past it again.
 */
export async function getUnseenWorkshopReward(
  talentId: string,
): Promise<WorkshopReward | null> {
  const [participations, grants] = await Promise.all([
    prisma.workshop_Participation.findMany({
      where: { talentId },
      select: {
        activityId: true,
        xpCelebrated: true,
        activity: { select: { slug: true } },
      },
    }),
    prisma.xpGrant.findMany({
      where: { talentId, source: 'workshop' },
      select: { sourceId: true, amount: true },
    }),
  ]);
  const earnedBySourceId = new Map(
    grants.map((grant) => [grant.sourceId, grant.amount]),
  );

  const upTo: WorkshopReward['upTo'] = [];
  let xp = 0;
  for (const participation of participations) {
    const earned =
      earnedBySourceId.get(
        workshopGrantSourceId(participation.activity.slug, talentId),
      ) ?? 0;
    if (earned <= participation.xpCelebrated) continue;
    xp += earned - participation.xpCelebrated;
    upTo.push({ activityId: participation.activityId, amount: earned });
  }
  return xp > 0 ? { xp, upTo } : null;
}

/**
 * Record what the dashboard showed, and only ever upwards.
 *
 * The amounts come from the client, and are not clamped to the grant on
 * purpose: a grant that fell after the page loaded must not pull the mark back
 * down, or the climb back would be celebrated a second time. An inflated amount
 * can only silence this talent's own celebration. Idempotent by its predicate,
 * so a second call, or a stale tab acknowledging less, changes nothing.
 */
export async function markWorkshopRewardsSeen(
  talentId: string,
  upTo: WorkshopReward['upTo'],
): Promise<void> {
  await prisma.$transaction(
    upTo.map(({ activityId, amount }) =>
      prisma.workshop_Participation.updateMany({
        where: { talentId, activityId, xpCelebrated: { lt: amount } },
        data: { xpCelebrated: amount },
      }),
    ),
  );
}

/** The most talent ids one erasure question may carry. */
export const WORKSHOP_ERASURE_BATCH_MAX = 500;

/**
 * Which of these talents Jump has erased, for a CTFd instance deciding which of
 * its accounts to delete.
 *
 * Positive proof only: an id comes back when its talent carries
 * `anonymizedAt`, and an id Jump does not know is simply absent. The plugin
 * deletes what comes back, so "unknown" must never read as "erased": a
 * development Jump re-seeded under an instance that still holds its old
 * accounts would otherwise have every one of them deleted, and so would a
 * production instance asked about by a misconfigured key. A deletion this
 * answer cannot prove is held, the same rule the Salesforce prune follows.
 */
export async function erasedTalentIds(talentIds: string[]): Promise<string[]> {
  if (talentIds.length === 0) return [];
  const rows = await prisma.talent.findMany({
    where: { id: { in: talentIds }, anonymizedAt: { not: null } },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}
