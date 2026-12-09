/**
 * The duck asks a talent what they thought of an event (#566). Which event,
 * when he comes and what holds him back have their own suites; what only a
 * browser shows is the chain: he comes on the home, « Plus tard » leaves a way
 * back to his question on another page, that way leads to the form, and once
 * it is answered nothing asks again, with no reload in between.
 */
import { test, expect } from '@playwright/test';
import { prisma } from './fixtures/db';
import { E2E, storageStatePath } from './fixtures/identities';

test.use({
  storageState: storageStatePath(E2E.talentAsked.email),
  // Asked for less motion, he fades in and stays put, so what beside him is
  // clicked holds still.
  contextOptions: { reducedMotion: 'reduce' },
});

test.beforeEach(async () => {
  // A second pass on the same fixture (`--repeat-each`) does not re-seed it.
  await prisma.feedback_Submission.deleteMany({
    where: { formId: E2E.feedbackFormId, talentId: E2E.talentAsked.talentId },
  });
});

test('demande son avis au talent, attend, puis ne demande plus', async ({
  page,
}) => {
  const question = page.getByRole('region', { name: 'Question de EpiDuck' });
  const callBack = page.getByRole('button', {
    name: 'EpiDuck a une question pour toi',
  });

  await page.goto('/');
  await expect(question).toContainText(E2E.askedEventName);
  // The migration's default line.
  await expect(question).toContainText('Tu me donnes ton avis, Sacha');
  // Far down the page, the header out of sight: the focus goes back to the
  // duck in it, and the talent stays where they were reading.
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ ...viewport, height: 360 });
  const scrollY = () => page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const reading = await scrollY();
  expect(reading).toBeGreaterThan(100);
  await question.getByRole('button', { name: 'Plus tard' }).click();
  await expect(question).toHaveCount(0);
  await expect(callBack).toBeFocused();
  expect(await scrollY()).toBe(reading);
  await page.setViewportSize(viewport);

  // Within the app: a full load would hide a question lost on the way.
  await page.getByRole('link', { name: 'Mon parcours' }).first().click();
  await expect(page).toHaveURL(/\/parcours$/);
  await callBack.click();
  const answer = question.getByRole('link', { name: 'Donner mon avis' });
  await expect(answer).toBeFocused();
  // Called for and put off: he drops it, and a tap is a game again.
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Parler à EpiDuck' }),
  ).toBeFocused();
  await expect(callBack).toHaveCount(0);

  // The next visit has it at hand again. The small bubble is not a target of
  // its own: a tap where it is drawn reaches him. Tapped until he comes: the
  // server draws the bubble, and a tap before the page is live does nothing.
  await page.reload();
  const sign = (await page.locator('[data-mascot-question]').boundingBox())!;
  await expect(async () => {
    await page.mouse.click(sign.x + 4, sign.y + sign.height / 2);
    await expect(question).toBeVisible({ timeout: 1000 });
  }).toPass();
  await answer.click();

  await expect(page.getByText("Qu'as-tu pensé de la journée ?")).toBeVisible();
  await expect(question).toHaveCount(0);
  await expect(callBack).toHaveCount(0);
  await page.getByPlaceholder('Ta réponse...').fill('Une très bonne journée.');
  // Sent once the chat has said its closing thanks, not on the click.
  const stored = page.waitForResponse((r) =>
    new URL(r.url()).pathname.endsWith('/submitFeedback'),
  );
  await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
  expect((await stored).ok()).toBe(true);

  await page.getByRole('link', { name: 'Accueil' }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === '/');
  await expect(
    page.getByRole('button', { name: 'Parler à EpiDuck' }),
  ).toBeVisible();
  await expect(callBack).toHaveCount(0);
});
