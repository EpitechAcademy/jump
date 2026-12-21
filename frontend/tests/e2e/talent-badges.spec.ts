/**
 * A badge earned is announced to its talent (#556). What the duck owes, how
 * it is laid out and what marks it told have their own suites; what only a
 * browser against the real server shows is the chain between them: a page
 * load finds the badges owed, his stage plays one scene for all of them, the
 * one on the run of days with the rest, the acknowledgement marks them, and
 * nothing is announced again. And a badge asked about from far down the page
 * is answered in sight.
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

  test('les voit une fois, dans une seule scène, celui de la série de jours avec les autres', async ({
    page,
  }) => {
    // Kit mounts the command at `/_app/remote/<module hash>/<export name>`.
    let acks = 0;
    page.on('request', (sent) => {
      if (new URL(sent.url()).pathname.endsWith('/ackCelebrations')) acks += 1;
    });
    const names = E2E.badges.map((badge) => badge.label).join(', ');
    // What a screen reader hears of his stage.
    const onStage = page.locator('p.sr-only[role="status"]');

    await page.goto('/');

    // One scene for the three badges, counted and named, and where they
    // went: the count of the collection, which holds exactly these three.
    await expect(onStage).toContainText(`3 nouveaux badges : ${names}.`);
    await expect(onStage).toContainText(/Mon Epidex : 3 sur \d+\./);

    // Escape moves on a beat and never closes his stage, which holds the
    // keyboard to its end (#594): closed under a scene still drawn, it let
    // Shift+Tab reach the page beneath its veil.
    const stage = page.getByRole('dialog', {
      name: 'Ton canard fête ce que tu as gagné',
    });
    await page.keyboard.press('Escape');
    for (const key of ['Shift+Tab', 'Tab']) {
      await page.keyboard.press(key);
      await expect(stage.locator(':focus')).toHaveCount(1);
    }
    // Each has its moment before his line for the lot, the migration's
    // default: longer than an assertion waits by default.
    await expect(onStage).toContainText('3 nouveaux badges pour ton Epidex', {
      timeout: 20_000,
    });

    // With his line, the way to the collection: the one thing the scene
    // offers.
    await expect(
      page.getByRole('link', { name: 'Voir tous mes badges' }),
    ).toHaveAttribute('href', '/parcours');

    // The scene asks nothing: Escape moves on, and he is back in the header.
    await page.keyboard.press('Escape');
    await expect(onStage).toHaveCount(0);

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
        name: new RegExp(`^${E2E.badges[0].label}, obtenu en `),
      }),
    ).toBeVisible();

    // Asked about a badge far down the page, he answers where the talent
    // is: his header is above the screen, so his water comes to them.
    await page.setViewportSize({ width: 390, height: 600 });
    const asked = page.getByRole('button', {
      name: new RegExp(`^${E2E.badges[0].label}, obtenu en `),
    });
    await asked.evaluate((badge) => badge.scrollIntoView({ block: 'start' }));
    await asked.click();
    await expect(
      page.locator('header a[aria-label="Accueil"]'),
    ).not.toBeInViewport();
    await expect(page.locator('[data-mascot-lane-duck]')).toBeInViewport({
      ratio: 1,
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(onStage).toHaveCount(0);
    expect(acks).toBe(1);
  });
});
