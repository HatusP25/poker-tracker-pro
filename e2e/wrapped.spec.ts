import { test, expect, type Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser } from './helpers';

/**
 * Poker Wrapped, end to end. Most of it runs under reduced motion, where every
 * slide lands on its final frame and waits: that is both a real mode people use
 * and the only honest way to assert on a show made of animation.
 */

const year = new Date().getFullYear();

/** Four nights: Ana wins the year, Beto is worst hit, Cami turns up once. */
async function seedYear(request: Parameters<typeof seedGroup>[0]) {
  const seed = await seedGroup(request, `Wrapped ${Date.now()}`, ['Ana', 'Beto', 'Cami'], 20);
  const [ana, beto, cami] = seed.players;
  const nights: [string, [string, number][]][] = [
    ['01-10', [[ana.id, 20], [beto.id, -20]]],
    ['01-17', [[ana.id, 10], [beto.id, -10]]],
    ['02-07', [[ana.id, 15], [beto.id, -20], [cami.id, 5]]],
    ['02-14', [[ana.id, -5], [beto.id, 5]]],
  ];
  for (const [date, results] of nights) {
    const res = await request.post('/api/sessions', {
      data: {
        groupId: seed.groupId,
        date: `${year}-${date}`,
        entries: results.map(([playerId, profit]) => ({ playerId, buyIn: 20, cashOut: 20 + profit })),
      },
    });
    expect(res.ok()).toBeTruthy();
  }
  return { ...seed, ana, beto, cami };
}

const slide = (page: Page, id: string) => page.locator(`.wr-slide:not(.is-leaving)[data-slide="${id}"]`);
const headline = (page: Page, name: string) => page.getByRole('heading', { name });

test.describe('Poker Wrapped', () => {
  test('plays the group’s year, then hands over to a player’s own', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const seed = await seedYear(request);

    // Straight from a shared link: no group picked, never opened the app.
    await page.goto(`/wrapped/${seed.groupId}?year=${year}`);
    await expect(page.getByRole('button', { name: 'Deal me in' })).toBeVisible();
    await page.getByRole('button', { name: 'Deal me in' }).click();

    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      const id = await page.locator('.wr-slide:not(.is-leaving)').last().getAttribute('data-slide');
      if (id && id !== seen[seen.length - 1]) seen.push(id);
      if (id === 'finale') break;
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(60);
    }
    expect(seen).toEqual([
      'nights', 'year', 'pot', 'best', 'point', 'worst', 'rivalry', 'belt', 'champion',
      'flashback', 'charges', 'roast', 'take', 'deck', 'credits', 'finale',
    ]);

    // The standings, and then everyone's own door.
    await expect(headline(page, 'Your seat’s warm')).toBeVisible();
    await page.getByRole('link', { name: 'Beto' }).click();
    await expect(page).toHaveURL(new RegExp(`/wrapped/${seed.groupId}/${seed.beto.id}\\?year=${year}$`));
    await expect(headline(page, `This is your ${year}`)).toBeVisible();

    await page.keyboard.press('ArrowRight');
    await expect(headline(page, 'You never missed a night')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(slide(page, 'you-money')).toContainText('-$45, good for 3rd of 3');

    // Closing lands in the app, in the right group.
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/insights$/);
    await expect(headline(page, 'Insights')).toBeVisible();
  });

  test('opens from Insights and runs with motion on', async ({ page, request }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const seed = await seedYear(request);
    await selectGroupInBrowser(page, { id: seed.groupId, name: 'Wrapped', defaultBuyIn: 20 });

    await page.goto('/insights');
    await page.getByRole('link', { name: 'Play the show' }).click();
    await expect(slide(page, 'intro')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(slide(page, 'nights')).toBeVisible();
    // Left alone, it moves on by itself.
    await expect(slide(page, 'year')).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press('ArrowLeft');
    await expect(slide(page, 'nights')).toBeVisible();

    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page).toHaveURL(/\/insights$/);
    expect(errors).toEqual([]);
  });

  test('the QR code’s page asks whose phone it is', async ({ page, request }) => {
    const seed = await seedYear(request);
    await page.goto(`/w/${seed.groupId}`);
    await expect(headline(page, 'Which one are you?')).toBeVisible();
    await page.getByRole('link', { name: 'Cami' }).click();
    await expect(page).toHaveURL(new RegExp(`/wrapped/${seed.groupId}/${seed.cami.id}$`));
  });

  test('says so when there is nothing to play', async ({ page, request }) => {
    const seed = await seedGroup(request, `Quiet ${Date.now()}`, ['Ana', 'Beto'], 20);
    await page.goto(`/wrapped/${seed.groupId}?year=${year}`);
    await expect(headline(page, `Nobody played in ${year}`)).toBeVisible();

    await page.goto('/wrapped/not-a-group');
    await expect(headline(page, 'This Wrapped won’t load')).toBeVisible();
  });
});
