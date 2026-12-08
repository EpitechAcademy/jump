/**
 * The feedback form the talent's duck invites them to answer (#566): which
 * event it is about, and where its questions are.
 */

import { prisma } from '#lib/server/db.ts';
import { eventPublicName, UNNAMED_EVENT_NAME } from '#lib/domain/event.ts';
import {
  eventToAskAbout,
  type FeedbackInvitation,
} from '#lib/domain/feedback.ts';
import {
  feedbackFormPath,
  feedbackParticipationWhere,
} from '#lib/server/feedbackForms.ts';

/**
 * The form `talentId` is still expected to answer, or null. The event is picked
 * first (`eventToAskAbout`), among those that carry a form, and its form judged
 * after: while an event whose form is answered, unpublished or not asked for is
 * the one picked, nothing is owed, and no older event is asked about instead.
 *
 * Read through the enrolments the form's own page accepts
 * (`feedbackParticipationWhere`), so the invitation never leads to a refusal.
 */
export async function loadFeedbackInvitation(
  talentId: string,
  now: Date = new Date(),
): Promise<FeedbackInvitation | null> {
  const enrolments = await prisma.participation.findMany({
    where: {
      AND: [
        feedbackParticipationWhere(talentId),
        { event: { feedbackFormId: { not: null }, date: { lte: now } } },
      ],
    },
    // Two events expected at the same hour: the same one on every load.
    orderBy: { eventId: 'asc' },
    select: {
      event: {
        select: {
          id: true,
          publicName: true,
          date: true,
          endDate: true,
          startMinutes: true,
          campus: { select: { timezone: true } },
          feedbackForm: {
            select: {
              id: true,
              slug: true,
              status: true,
              allowsAuthenticatedAccess: true,
              dashboardNudge: true,
            },
          },
          feedbackSubmissions: {
            where: { talentId },
            select: { formId: true },
          },
        },
      },
    },
  });
  const event = eventToAskAbout(
    enrolments.map(({ event }) => ({
      ...event,
      timezone: event.campus.timezone,
    })),
    now,
  );
  const form = event?.feedbackForm;
  if (!event || !form) return null;
  const asked =
    form.status === 'published' &&
    form.allowsAuthenticatedAccess &&
    form.dashboardNudge;
  const answered = event.feedbackSubmissions.some((s) => s.formId === form.id);
  if (!asked || answered) return null;
  return {
    eventName: eventPublicName(event) ?? UNNAMED_EVENT_NAME,
    href: feedbackFormPath(event.id, form.slug),
  };
}
