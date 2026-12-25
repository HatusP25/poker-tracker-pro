import { test, expect, type Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser } from './helpers';

/**
 * Poker Wrapped, end to end. Most of it runs under reduced motion, where every
 * slide lands on its final frame and waits: that is both a real mode people use
 * and the only honest way to assert on a show made of animation.
 */

const year = new Date().getFullYear();

type Api = Parameters<typeof seedGroup>[0];

/** What the switch in Settings does. The show is hidden until then (D-016). */
async function release(request: Api, groupId: string) {
  const res = await request.patch(`/api/groups/${groupId}`, { data: { wrappedEnabled: true } });
  expect(res.ok()).toBeTruthy();
}

/** Four nights: Ana wins the year, Beto is worst hit, Cami turns up once. */
async function seedYear(request: Api, { released = true } = {}) {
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
  if (released) await release(request, seed.groupId);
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
    // CI draws the 3D stage without a GPU, at a frame a second or less.
    test.slow();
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
    await expect(slide(page, 'year')).toBeVisible({ timeout: 60_000 });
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
    await release(request, seed.groupId);
    await page.goto(`/wrapped/${seed.groupId}?year=${year}`);
    await expect(headline(page, `Nobody played in ${year}`)).toBeVisible();

    await page.goto('/wrapped/not-a-group');
    await expect(headline(page, 'This Wrapped won’t load')).toBeVisible();
  });

  test('stays hidden until it is released from Settings', async ({ page, request }) => {
    // The Dashboard banner only runs in December and January; hold the date there.
    await page.clock.setFixedTime(new Date(`${year}-12-27T20:00:00`));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const seed = await seedYear(request, { released: false });
    await selectGroupInBrowser(page, { id: seed.groupId, name: 'Wrapped', defaultBuyIn: 20 });
    const banner = page.getByRole('link', { name: `Your ${year} Wrapped is here` });
    const play = page.getByRole('link', { name: 'Play the show' });

    // No way in from the app...
    await page.goto('/');
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(banner).toHaveCount(0);
    await page.goto('/insights');
    await expect(page.getByRole('heading', { name: 'Poker Wrapped' })).toBeVisible();
    await expect(play).toHaveCount(0);
    await page.goto(`/stats/player/${seed.ana.id}`);
    await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Wrapped', exact: true })).toHaveCount(0);

    // ...nor by link, and the page never asks for the year's numbers.
    const asked: string[] = [];
    page.on('request', (r) => r.url().includes('/wrapped?') && asked.push(r.url()));
    for (const path of [`/wrapped/${seed.groupId}`, `/wrapped/${seed.groupId}/${seed.ana.id}`, `/w/${seed.groupId}`]) {
      await page.goto(path);
      await expect(headline(page, 'Not yet')).toBeVisible();
    }
    expect(asked).toEqual([]);

    // The host can look first, without releasing it.
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Release it' }).click();
    await page.getByRole('link', { name: 'Preview it first' }).click();
    await expect(page.getByRole('button', { name: 'Deal me in' })).toBeVisible();
    await page.goto(`/wrapped/${seed.groupId}`);
    await expect(headline(page, 'Not yet')).toBeVisible();

    // Released: a phone already waiting on the link opens by itself.
    const phone = await page.context().newPage();
    await phone.goto(`/w/${seed.groupId}`);
    await expect(headline(phone, 'Not yet')).toBeVisible();
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Release it' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Release it' }).click();
    await expect(page.getByText('Everyone in the group can play it')).toBeVisible();
    await expect(headline(phone, 'Which one are you?')).toBeVisible({ timeout: 15_000 });
    await phone.close();
    await page.goto('/');
    await expect(banner).toBeVisible();
    await page.goto('/insights');
    await expect(play).toBeVisible();

    // And it goes back in the box.
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Hide it again' }).click();
    await expect(page.getByRole('button', { name: 'Release it' })).toBeVisible();
    await page.goto(`/w/${seed.groupId}`);
    await expect(headline(page, 'Not yet')).toBeVisible();
  });
});
