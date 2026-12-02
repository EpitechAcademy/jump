/**
 * A badge earned is announced to its talent (#556). What the duck owes, how
 * it is laid out and what marks it told have their own suites; what only a
 * browser against the real server shows is the chain between them: a page
 * load finds the badges owed, his stage plays one scene for those an effort
 * earned, he says the one a visit earned in his bubble and never on stage,
 * the acknowledgement marks all of them, and nothing is announced again.
 */
import { test, expect } from '@playwright/test';
import { E2E, storageStatePath } from './fixtures/identities';
import { prisma } from './fixtures/db';

test.describe('un talent à qui le canard doit l’annonce de ses badges', () => {
  test.use({
    storageState: storageStatePath(E2E.talentBadged.email),
    // Asked for less motion, the scene fades in where it stands and he does
    // not fly back to the header: every beat is still said, which is what is
    // read here, and nothing moves under an assertion.
    contextOptions: { reducedMotion: 'reduce' },
  });

  test('les voit une fois : une scène pour ceux d’un effort, une bulle pour celui d’une visite', async ({
    page,
  }) => {
    // Kit mounts the command at `/_app/remote/<module hash>/<export name>`.
    let acks = 0;
    page.on('request', (sent) => {
      if (new URL(sent.url()).pathname.endsWith('/ackCelebrations')) acks += 1;
    });
    const [first, second] = E2E.badges.efforts;
    const visit = E2E.badges.visit;
    // What a screen reader hears of each: his stage's region, then the
    // header's, which is silent while he is on stage.
    const onStage = page.locator('p.sr-only[role="status"]');
    const inHeader = page.locator('p.sr-only[aria-live="polite"]:not([role])');

    await page.goto('/');

    // One scene for the two badges an effort earned, counted and named, and
    // the badge a visit earned is not in it.
    await expect(onStage).toContainText(
      `2 nouveaux badges : ${first.label}, ${second.label}.`,
    );
    await expect(onStage).not.toContainText(visit.label);
    // Then his line for the lot, the migration's default.
    await expect(onStage).toContainText('2 nouveaux badges pour ton Epidex');

    // The scene asks nothing: Escape moves on, and he is back in the header,
    // where he says the badge of the visit, named, with its condition since
    // nobody wrote it a line.
    await page.keyboard.press('Escape');
    await expect(onStage).toHaveCount(0);
    await expect(inHeader).toContainText(`Nouveau badge : ${visit.label}.`);
    await expect(inHeader).toContainText(visit.condition);

    // One acknowledgement for the page, and it marked the three badges told.
    expect(acks).toBe(1);
    await expect
      .poll(() =>
        prisma.badge_Award.count({
          where: { talentId: E2E.talentBadged.talentId, seenAt: null },
        }),
      )
      .toBe(0);

    // Owed once: the collection draws them earned, and no page announces
    // them again.
    await page.goto('/parcours');
    await expect(
      page.getByRole('button', {
        name: new RegExp(`^${first.label}, obtenu en `),
      }),
    ).toBeVisible();
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(onStage).toHaveCount(0);
    await expect(inHeader).not.toContainText(visit.label);
    expect(acks).toBe(1);
  });
});
