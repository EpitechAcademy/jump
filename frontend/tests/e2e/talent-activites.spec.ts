/**
 * The beat the whole feature is built around, and the only place it can be
 * asserted: the talent is on another tab while the XP arrive.
 *
 * Everything else about the activities is covered without a browser: the ticket
 * has its own round trip, and the callback, which grants the points CTFd
 * reports, has an integration suite that drives the route. What none of them can
 * see is that the
 * page ALREADY MOUNTED when the reward appears: the talent walks the activity in
 * a second tab, comes back, the dashboard revalidates, and only then does `data`
 * carry something to celebrate. A celebration wired to mount does nothing there,
 * silently, which is exactly what shipped and what this spec exists to catch.
 */
import { createHmac } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { E2E, storageStatePath } from './fixtures/identities';

const SECRET = process.env.WORKSHOP_TICKET_SECRET ?? '';

/** The plugin's contract, in the two lines this spec needs. */
function signedCallback(body: string): Record<string, string> {
  const callbackKey = createHmac('sha256', SECRET)
    .update('jump/callback')
    .digest('hex');
  const ts = String(Math.floor(Date.now() / 1000));
  return {
    'content-type': 'application/json',
    'x-timestamp': ts,
    'x-signature':
      'sha256=' +
      createHmac('sha256', callbackKey).update(`${ts}.${body}`).digest('hex'),
  };
}

test.describe('un talent inscrit à un événement qui propose une activité', () => {
  test.use({ storageState: storageStatePath(E2E.talentWorkshop.email) });

  test('voit l’activité du jour en tête, puis ses XP au retour sur l’onglet', async ({
    page,
    request,
  }) => {
    expect(
      SECRET,
      'WORKSHOP_TICKET_SECRET must be set: it is declared in frontend/.env.test.defaults, which `bun run test:e2e` sources',
    ).not.toBe('');

    await page.goto('/');
    // The event runs today, so its activities are the hero, not a row further
    // down.
    const hero = page.getByRole('region', { name: 'En ce moment' });
    await expect(hero).toBeVisible();
    const enter = hero.locator(`form[action="/activites/${E2E.workshopSlug}"]`);
    await expect(enter).toBeVisible();
    // A new tab, which is what leaves this one alive to come back to.
    await expect(enter).toHaveAttribute('target', '_blank');
    await expect(hero).toContainText(E2E.workshopLabel);

    // The talent enters. Done over the action rather than by writing the row, so
    // what pins the event and the campus is the code that will pin them in
    // production.
    const entry = await request.post(`/activites/${E2E.workshopSlug}`, {
      // Form-encoded and empty, which is what the submit above sends: a kit
      // action refuses anything else with a 415 before it runs. The Origin is
      // what a browser sends too, and kit's own CSRF check answers 403 without
      // it, which is the right refusal and not the one under test here.
      form: {},
      headers: {
        origin: new URL(page.url()).origin,
        // A document request, like the submit. Without it kit negotiates the
        // action down its JSON branch and answers 200 with the redirect in the
        // body, which would assert the wrong half of the contract.
        accept: 'text/html',
      },
      maxRedirects: 0,
    });
    expect(entry.status()).toBe(303);
    expect(entry.headers()['location']).toContain('/jump/enter?t=');

    // CTFd reports half the steps, worth 300 points. Nothing on this page
    // witnesses it: the dashboard is already open and nothing reloads it.
    const body = JSON.stringify({
      instanceSlug: E2E.workshopInstanceSlug,
      contentSlug: E2E.workshopSlug,
      talentId: E2E.talentWorkshop.talentId,
      solvedSteps: 5,
      totalSteps: 10,
      isComplete: false,
      points: 300,
    });
    const callback = await request.post('/api/workshops/callback', {
      headers: signedCallback(body),
      data: body,
    });
    expect(callback.status()).toBe(200);

    // The acknowledgement is held until the talent has come back twice, so the
    // second return revalidates while the server still owes the same XP. That
    // is the window where the page has to know it already celebrated them, and
    // where re-running the effect must not cut the float it is already playing.
    // Kit mounts the command at `/_app/remote/<module hash>/<export name>`.
    const isAck = (url: string) =>
      new URL(url).pathname.endsWith('/ackCelebrations');
    let acks = 0;
    page.on('request', (sent) => {
      if (isAck(sent.url())) acks += 1;
    });
    let releaseAck!: () => void;
    const ackHeld = new Promise<void>((resolve) => (releaseAck = resolve));
    await page.route(
      (url) => isAck(url.href),
      async (route) => {
        await ackHeld;
        await route.continue();
      },
    );
    const revalidated = () =>
      page.waitForResponse((response) =>
        response.url().includes('__data.json'),
      );

    // Coming back to the tab is the trigger, and the only one.
    let revalidation = revalidated();
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    await revalidation;
    revalidation = revalidated();
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    await revalidation;
    const ackLanded = page.waitForResponse((response) => isAck(response.url()));
    releaseAck();
    expect((await ackLanded).status()).toBe(200);

    // The 300 points CTFd reported, one XP each, said by the duck on his
    // stage (#540) in the migration's default line for activity XP. Asserted
    // on his bubble rather than on the float, which counts its number up over
    // 900 ms: the bubble carries the amount as one string for the whole beat.
    const said = page.getByText('Ton activité avance : +300 XP !', {
      exact: false,
    });
    const bubble = page.getByText(
      'Ton activité avance : +300 XP ! Continue, chaque étape compte.',
      { exact: true },
    );
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveCount(1);
    // Acknowledged once. That it carried the amount on screen is what the
    // reload below asserts: nothing is owed any more.
    expect(acks).toBe(1);
    await expect(page.getByText('Activité en cours')).toBeVisible();
    // His stage holds the keyboard as it holds the pointer (#594): tabbing
    // through it never reaches the page hidden under its veil.
    const stage = page.getByRole('dialog', {
      name: 'Ton canard fête ce que tu as gagné',
    });
    for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      await expect(stage.locator(':focus')).toHaveCount(1);
    }
    await expect(hero).toContainText('Étape 6 / 10');

    // And it is owed once. A second return celebrates nothing, because the
    // acknowledgement went out with the first.
    await page.reload();
    await expect(hero).toContainText('Étape 6 / 10');
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    await expect(said).toHaveCount(0);
  });
});
