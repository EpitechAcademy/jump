import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { prisma } from '#lib/server/db.ts';
import { eventStartInstant } from '#lib/domain/event.ts';
import { fromWallClock } from '#lib/domain/planningTime.ts';
import { loadFeedbackInvitation } from '#lib/server/talent/feedbackInvitation.ts';
import { assertTestDatabase } from './testDatabase';

/**
 * The form the duck invites a talent to answer (#566), read off a real
 * database: which event is the domain's (`feedback.test.ts`), what is proved
 * here is that the enrolment, the form's switches and the talent's answers are
 * all read, each alone being enough to keep him quiet.
 */
describe('the feedback form the duck asks for (integration)', () => {
  const stamp = Date.now();
  const PARIS = 'Europe/Paris';
  const NOW = fromWallClock('2026-12-10', '18:00', PARIS);
  const slug = `invitation-${stamp}`;

  let campusId = '';
  let talentId = '';
  let formId = '';
  let lastClubId = '';

  async function club(day: string, publicName: string): Promise<string> {
    const event = await prisma.event.create({
      data: {
        titre: `${publicName} ${stamp}`,
        publicName,
        campusId,
        date: eventStartInstant(day, PARIS),
        devActivatedAt: NOW,
        modules: { create: { moduleKey: 'inscrits' } },
        feedbackFormId: formId,
      },
    });
    await prisma.participation.create({
      data: {
        talentId,
        eventId: event.id,
        campusId,
        shownInDevSpace: true,
        sfMemberStatus: 'READY',
      },
    });
    return event.id;
  }

  beforeAll(async () => {
    assertTestDatabase();
    campusId = (
      await prisma.campus.create({
        data: { name: `Test Invitation ${stamp}`, timezone: PARIS },
      })
    ).id;
    talentId = (
      await prisma.talent.create({ data: { prenom: 'Lina', nom: 'Avis' } })
    ).id;
    formId = (
      await prisma.feedback_Form.create({ data: { slug, title: slug } })
    ).id;
    await club('2026-12-02', 'Club passé');
    lastClubId = await club('2026-12-09', 'Dernier club');
    await club('2026-12-16', 'Prochain club');
  });

  beforeEach(async () => {
    await prisma.feedback_Submission.deleteMany({ where: { formId } });
    await prisma.feedback_Form.update({
      where: { id: formId },
      data: {
        status: 'published',
        allowsAuthenticatedAccess: true,
        dashboardNudge: true,
      },
    });
    await prisma.participation.updateMany({
      where: { talentId },
      data: { shownInDevSpace: true, sfMemberStatus: 'READY' },
    });
  });

  afterAll(async () => {
    try {
      await prisma.feedback_Submission.deleteMany({ where: { formId } });
      await prisma.talent.deleteMany({ where: { id: talentId } });
      await prisma.event.deleteMany({ where: { campusId } });
      await prisma.feedback_Form.deleteMany({ where: { id: formId } });
      await prisma.campus.deleteMany({ where: { id: campusId } });
    } catch {
      // ignore: the test database is disposable
    }
  });

  it('asks about the last club while the next one is already booked', async () => {
    expect(await loadFeedbackInvitation(talentId, NOW)).toEqual({
      eventName: 'Dernier club',
      href: `/feedback/${lastClubId}/${slug}`,
    });
  });

  it('asks nothing more once it is answered, older clubs included', async () => {
    await prisma.feedback_Submission.create({
      data: { formId, talentId, eventId: lastClubId, source: 'authenticated' },
    });
    expect(await loadFeedbackInvitation(talentId, NOW)).toBeNull();
  });

  it.each([
    { dashboardNudge: false },
    { status: 'draft' as const },
    { allowsAuthenticatedAccess: false },
  ])('asks nothing for a form that is not asked for: %o', async (data) => {
    await prisma.feedback_Form.update({ where: { id: formId }, data });
    expect(await loadFeedbackInvitation(talentId, NOW)).toBeNull();
  });

  it('reads the shown enrolments only', async () => {
    await prisma.participation.updateMany({
      where: { talentId },
      data: { shownInDevSpace: false, sfMemberStatus: 'DESISTE' },
    });
    expect(await loadFeedbackInvitation(talentId, NOW)).toBeNull();
  });
});
