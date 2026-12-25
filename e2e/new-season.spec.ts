import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser, type SeededGroup } from './helpers';

/**
 * New Year: the race starts over on its own and last year stays one pick away.
 * The browser's clock is faked, since the current season follows the viewer's. The
 * years are past ones because the server refuses nights dated in the future.
 */

const addNight = async (
  request: APIRequestContext,
  seed: SeededGroup,
  date: string,
  aliceCashOut: number
) => {
  const res = await request.post('/api/sessions', {
    data: {
      groupId: seed.groupId,
      date,
      entries: [
        { playerId: seed.players[0].id, buyIn: 100, cashOut: aliceCashOut },
        { playerId: seed.players[1].id, buyIn: 100, cashOut: 200 - aliceCashOut },
      ],
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
};

const setup = async (page: Page, request: APIRequestContext) => {
  const seed = await seedGroup(request, `New Year ${Date.now()}`, ['Alice', 'Bob'], 100);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'New Year', defaultBuyIn: 100 });
  // Alice ends 2025 on +60, the last night being New Year's Eve itself.
  await addNight(request, seed, '2025-06-05', 140);
  await addNight(request, seed, '2025-12-31', 120);
  return seed;
};

const wrapped = (page: Page) => page.locator('section', { hasText: 'Poker Wrapped' });

test('New Year’s Eve is still 2025', async ({ page, request }) => {
  await page.clock.setFixedTime(new Date(2025, 11, 31, 23, 30));
  await setup(page, request);

  await page.goto('/stats/standings');
  await expect(page.getByText(/2025 season · 2 nights/)).toBeVisible();
  await expect(page.getByText('+$60').first()).toBeVisible();
});

test('1 January starts from zero and names the champion to beat', async ({ page, request }) => {
  await page.clock.setFixedTime(new Date(2026, 0, 1, 0, 30));
  await setup(page, request);

  await page.goto('/stats/standings');
  await expect(page.getByText("2026 season: everyone's back to zero")).toBeVisible();
  await expect(page.getByText(/Alice won the 2025 season with \+\$60/)).toBeVisible();

  // Last year is intact, one pick away.
  await page.getByLabel('Season').click();
  await page.getByRole('option', { name: '2025 season' }).click();
  await expect(page.getByText(/2025 season · 2 nights/)).toBeVisible();

  await page.goto('/');
  await expect(page.getByText('Top of the table · 2026 season')).toBeVisible();
  await expect(page.getByText(/Alice won the 2025 season with \+\$60/)).toBeVisible();

  // Nothing to wrap in 2026 yet, so Wrapped keeps last year's story.
  await page.goto('/insights');
  await expect(wrapped(page).getByText('Champion of 2025')).toBeVisible();
});

test('the first night of 2026 opens the new race everywhere', async ({ page, request }) => {
  await page.clock.setFixedTime(new Date(2026, 0, 9, 12, 0));
  const seed = await setup(page, request);
  await addNight(request, seed, '2026-01-08', 70);

  await page.goto('/stats/standings');
  await expect(page.getByText(/2026 season · 1 night /)).toBeVisible();
  await expect(page.getByText('+$30').first()).toBeVisible();

  // Alice: down $30 this season, up $30 across her career.
  await page.goto(`/stats/player/${seed.players[0].id}`);
  await expect(page.getByText('2026 season balance')).toBeVisible();
  await expect(page.getByText(/^[-−]\$30\.00$/).first()).toBeVisible();
  await page.getByLabel('Season').click();
  await page.getByRole('option', { name: 'All time' }).click();
  await expect(page.getByText('Career balance')).toBeVisible();
  await expect(page.getByText('+$30.00').first()).toBeVisible();

  await page.goto('/stats/trends');
  await expect(page.getByText('Cumulative profit per player · 2026 season')).toBeVisible();

  await page.goto('/insights');
  await expect(wrapped(page).getByText('Champion of 2026')).toBeVisible();
});
