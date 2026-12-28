import { test, expect, APIRequestContext, Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser, SeededGroup } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
// Computed once, with a month of slack either side, so neither the timezone nor
// midnight can push the night out of the pool.
const NOW = Date.now();
const isoDay = (offsetDays: number) =>
  new Date(NOW + offsetDays * DAY).toISOString().slice(0, 10);

async function startNight(request: APIRequestContext, seed: SeededGroup): Promise<string> {
  const res = await request.post('/api/live-sessions/start', {
    data: {
      groupId: seed.groupId,
      date: isoDay(0),
      startTime: '20:00',
      players: seed.players.map((p) => ({ playerId: p.id, buyIn: 5 })),
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()).id;
}

/** Opens a page and waits for the night's contributions to have been answered. */
async function gotoAnswered(page: Page, url: string) {
  const answered = page.waitForResponse((r) => r.url().includes('/api/prize-pools/sessions/'));
  await page.goto(url);
  await answered;
}

test('a live night shows what each player owes the pool', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool ${NOW}`, ['Ana', 'Luis'], 5);
  const pool = await request.post('/api/prize-pools', {
    data: { groupId: seed.groupId, startDate: isoDay(-30), endDate: isoDay(30) },
  });
  expect(pool.ok(), await pool.text()).toBeTruthy();
  const sessionId = await startNight(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Pool', defaultBuyIn: 5 });

  await page.goto(`/live/${sessionId}`);
  const block = page.getByTestId('prize-pool-night');
  await expect(block).toContainText('Prize pool · collect $1.00 tonight');
  await expect(block.getByRole('listitem')).toHaveText([/Ana.*1 buy-in.*\$0\.50/, /Luis.*1 buy-in.*\$0\.50/]);

  await page.getByRole('button', { name: 'Rebuy', exact: true }).click();
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: /Ana/ }).click();
  await page.getByRole('button', { name: 'Add Rebuy' }).last().click();

  await expect(block).toContainText('collect $1.50 tonight');
  await expect(block.getByRole('listitem')).toHaveText([/Ana.*2 buy-ins.*\$1\.00/, /Luis.*1 buy-in.*\$0\.50/]);

  await page.getByRole('button', { name: 'End Session' }).click();
  await page.getByTestId('cashout-input-Ana').fill('0');
  await page.getByTestId('cashout-input-Luis').fill('15');
  await page.getByRole('button', { name: 'End Session' }).last().click();

  await expect(page).toHaveURL(/\/settlement$/);
  await expect(block).toContainText('Prize pool · collect $1.50 tonight');
  await expect(block.getByRole('listitem')).toHaveText([/Ana.*2 buy-ins.*\$1\.00/, /Luis.*1 buy-in.*\$0\.50/]);
});

test('a group without a pool sees nothing new', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E No Pool ${NOW}`, ['Ana', 'Luis'], 5);
  const sessionId = await startNight(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E No Pool', defaultBuyIn: 5 });

  await gotoAnswered(page, `/live/${sessionId}`);
  await expect(page.getByText('Current Standings')).toBeVisible();
  await expect(page.getByTestId('prize-pool-night')).toHaveCount(0);
});
