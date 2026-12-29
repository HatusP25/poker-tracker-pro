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
  await expect(block.getByRole('listitem')).toHaveText([/Ana.*\$5 in.*\$0\.50/, /Luis.*\$5 in.*\$0\.50/]);

  await page.getByRole('button', { name: 'Rebuy', exact: true }).click();
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: /Ana/ }).click();
  await page.getByRole('button', { name: 'Add Rebuy' }).last().click();

  await expect(block).toContainText('collect $1.50 tonight');
  await expect(block.getByRole('listitem')).toHaveText([/Ana.*\$10 in.*\$1\.00/, /Luis.*\$5 in.*\$0\.50/]);

  await page.getByRole('button', { name: 'End Session' }).click();
  await page.getByTestId('cashout-input-Ana').fill('0');
  await page.getByTestId('cashout-input-Luis').fill('15');
  await page.getByRole('button', { name: 'End Session' }).last().click();

  await expect(page).toHaveURL(/\/settlement$/);
  await expect(block).toContainText('Prize pool · collect $1.50 tonight');
  await expect(block.getByRole('listitem')).toHaveText([/Ana.*\$10 in.*\$1\.00/, /Luis.*\$5 in.*\$0\.50/]);
});

test('a group without a pool sees nothing new', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E No Pool ${NOW}`, ['Ana', 'Luis'], 5);
  const sessionId = await startNight(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E No Pool', defaultBuyIn: 5 });

  await gotoAnswered(page, `/live/${sessionId}`);
  await expect(page.getByText('Current Standings')).toBeVisible();
  await expect(page.getByTestId('prize-pool-night')).toHaveCount(0);
});

/** A season around today, so "the current season" holds the pool on any day of the year. */
async function seedSeason(request: APIRequestContext, seed: SeededGroup) {
  const res = await request.post('/api/seasons', {
    data: { groupId: seed.groupId, name: 'Around today', startDate: isoDay(-60), endDate: isoDay(60) },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
}

/** A finished night: Ana wins $5 from Luis. */
async function recordNight(request: APIRequestContext, seed: SeededGroup) {
  const [ana, luis] = seed.players;
  const res = await request.post('/api/sessions', {
    data: {
      groupId: seed.groupId,
      date: isoDay(0),
      entries: [
        { playerId: ana.id, buyIn: 5, cashOut: 10 },
        { playerId: luis.id, buyIn: 5, cashOut: 0 },
      ],
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
}

async function fillPoolDates(page: Page) {
  const settings = page.getByTestId('prize-pool-settings');
  await settings.getByLabel('Starts').fill(isoDay(-30));
  await settings.getByLabel('Ends').fill(isoDay(30));
  return settings;
}

test('a pool set up in Settings appears on Standings', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool Standings ${NOW}`, ['Ana', 'Luis'], 5);
  await seedSeason(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Standings', defaultBuyIn: 5 });

  await page.goto('/settings');
  const settings = await fillPoolDates(page);
  await expect(settings.getByLabel('Add', { exact: true })).toHaveValue('0.50');
  await expect(settings.getByLabel('For every')).toHaveValue('5');
  await settings.getByRole('button', { name: 'Add prize pool' }).click();
  await expect(settings.getByRole('listitem')).toContainText('$0.50 for every $5 ·');

  await recordNight(request, seed);
  await page.goto('/stats');

  const card = page.getByTestId('prize-pool-card');
  await expect(card).toContainText(`${isoDay(30).slice(0, 4)} prize pool`);
  // Two buy-ins at $0.50, half of it to the leader.
  await expect(card).toContainText('$1.00');
  await expect(card.getByRole('listitem').first()).toContainText(/1.*Ana.*\+\$5.*\$0\.50/);
  const putIn = card.getByRole('list', { name: 'Who put it in' }).getByRole('listitem');
  await expect(putIn).toHaveText([/Ana.*\$5 in.*\$0\.50/, /Luis.*\$5 in.*\$0\.50/]);
  await expect(card).toContainText('Needs 1 of 1 night');
  await expect(card).not.toContainText('of 1 nights');
  await expect(card).toContainText('$0.20 unassigned');
  await expect(card).toContainText('Regulars only, so this can differ from the podium.');
});

test('Settings says how many past nights a pool would count', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool Past ${NOW}`, ['Ana', 'Luis'], 5);
  await recordNight(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Past', defaultBuyIn: 5 });

  await page.goto('/settings');
  const settings = await fillPoolDates(page);
  await expect(settings).toContainText('1 night already played will count.');
});

test('a pool can be edited and deleted, and a bad split is refused', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool Edit ${NOW}`, ['Ana', 'Luis'], 5);
  await seedSeason(request, seed);
  const created = await request.post('/api/prize-pools', {
    data: { groupId: seed.groupId, startDate: isoDay(-30), endDate: isoDay(30) },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Edit', defaultBuyIn: 5 });

  // No nights yet: the pool is there, beside the season's kickoff.
  await page.goto('/stats');
  const card = page.getByTestId('prize-pool-card');
  await expect(card).toContainText('$0.00');
  await expect(card).toContainText('It starts with the first night.');

  await page.goto('/settings');
  const settings = page.getByTestId('prize-pool-settings');
  await settings.getByRole('button', { name: /^Edit/ }).click();
  await expect(settings).toContainText('Changing this recalculates the whole pool.');
  await settings.getByLabel('1st place %').fill('60');
  await settings.getByRole('button', { name: 'Save pool' }).click();
  await expect(settings.getByRole('alert')).toHaveText(
    'The split must be whole percentages adding up to 100.'
  );
  await settings.getByLabel('2nd place %').fill('20');
  await settings.getByRole('button', { name: 'Save pool' }).click();
  await expect(settings.getByRole('listitem')).toContainText('60/20/20');

  await settings.getByRole('button', { name: /^Delete/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Saved nights are not affected.');
  await page.getByRole('button', { name: 'Delete pool' }).click();
  await expect(settings.getByRole('listitem')).toHaveCount(0);
});

test('no pool, no card', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool None ${NOW}`, ['Ana', 'Luis'], 5);
  await recordNight(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E None', defaultBuyIn: 5 });

  const answered = page.waitForResponse((r) => r.url().includes('/api/prize-pools/groups/'));
  await page.goto('/stats');
  await answered;
  await expect(page.getByText(/ranked by total balance/)).toBeVisible();
  await expect(page.getByTestId('prize-pool-card')).toHaveCount(0);
});

test('a calendar-year pool shows in a season that starts a week into it', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool Late Season ${NOW}`, ['Ana', 'Luis'], 5);
  const season = await request.post('/api/seasons', {
    data: { groupId: seed.groupId, name: 'Season 3', startDate: isoDay(-23), endDate: isoDay(30) },
  });
  expect(season.ok(), await season.text()).toBeTruthy();
  const pool = await request.post('/api/prize-pools', {
    data: { groupId: seed.groupId, startDate: isoDay(-30), endDate: isoDay(30) },
  });
  expect(pool.ok(), await pool.text()).toBeTruthy();
  await recordNight(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Late Season', defaultBuyIn: 5 });

  await page.goto('/stats');
  await expect(page.getByText(/^Season 3 ·/)).toBeVisible();
  const card = page.getByTestId('prize-pool-card');
  await expect(card).toContainText('$1.00');
  // The podium covers fewer days than the pool, so the card says which it counts.
  await expect(card).toContainText('Counts the nights from');
});

test('a bad answer about the pool leaves the rest of the night working', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool Broken ${NOW}`, ['Ana', 'Luis'], 5);
  const sessionId = await startNight(request, seed);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Broken', defaultBuyIn: 5 });
  // No list of players is something the card cannot draw.
  await page.route(/\/api\/prize-pools\/sessions\//, (route) => route.fulfill({ json: { total: 1 } }));

  await page.goto(`/live/${sessionId}`);
  await expect(page.getByText('The prize pool broke')).toBeVisible();
  await expect(page.getByText('Current Standings')).toBeVisible();

  await page.getByRole('button', { name: 'End Session' }).click();
  await page.getByTestId('cashout-input-Ana').fill('0');
  await page.getByTestId('cashout-input-Luis').fill('10');
  await page.getByRole('button', { name: 'End Session' }).last().click();

  await expect(page).toHaveURL(/\/settlement$/);
  await expect(page.getByText('The prize pool broke')).toBeVisible();
  await expect(page.getByText('Final results')).toBeVisible();
});

test('Settings says when the pools could not be loaded', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool Unloaded ${NOW}`, ['Ana', 'Luis'], 5);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Unloaded', defaultBuyIn: 5 });
  await page.route(/\/api\/prize-pools\/groups\//, (route) => route.fulfill({ status: 500, json: {} }));

  await page.goto('/settings');
  const settings = page.getByTestId('prize-pool-settings');
  await expect(settings.getByRole('alert')).toContainText("The prize pools couldn't be loaded.");
  await expect(settings).not.toContainText('No prize pool yet.');
  await expect(settings.getByLabel('Starts')).toHaveValue('');
  await expect(settings.getByLabel('Ends')).toHaveValue('');
});

test('a night shows its saved hands and its pool, and a backup carries both', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Pool And Hands ${NOW}`, ['Ana', 'Luis'], 5);
  const pool = await request.post('/api/prize-pools', {
    data: { groupId: seed.groupId, startDate: isoDay(-30), endDate: isoDay(30) },
  });
  expect(pool.ok(), await pool.text()).toBeTruthy();
  const sessionId = await startNight(request, seed);
  const [ana, luis] = seed.players;
  const hand = await request.post(`/api/sessions/${sessionId}/hands`, {
    data: {
      board: '2s7d3c9hKs',
      seats: [{ playerId: ana.id, cards: 'AsAh' }, { playerId: luis.id, cards: 'KdKc' }],
      allInStreet: 'preflop',
      pot: 10,
    },
  });
  expect(hand.ok(), await hand.text()).toBeTruthy();
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Both', defaultBuyIn: 5 });

  await page.goto(`/live/${sessionId}`);
  await expect(page.getByTestId('prize-pool-night')).toContainText('collect $1.00 tonight');
  await expect(page.getByText('1 saved')).toBeVisible();

  const ended = await request.post(`/api/live-sessions/${sessionId}/end`, {
    data: {
      endTime: '23:00',
      cashOuts: [{ playerId: ana.id, cashOut: 0 }, { playerId: luis.id, cashOut: 10 }],
    },
  });
  expect(ended.ok(), await ended.text()).toBeTruthy();
  await page.goto(`/live/${sessionId}/settlement`);
  await expect(page.getByTestId('prize-pool-night')).toContainText('collect $1.00 tonight');
  await expect(page.getByTestId('hand-of-the-night')).toContainText('$10 pot');

  const backup = await (await request.get(`/api/backup/export/${seed.groupId}`)).body();
  await page.goto('/settings');
  await page.getByRole('checkbox', { name: /skip/i }).uncheck();
  await page.locator('#backup-file-input').setInputFiles({
    name: 'poker-backup.json',
    mimeType: 'application/json',
    buffer: backup,
  });
  await expect(page.getByText(/^Imported: .* 1 hands, .* 1 prize pools$/)).toBeVisible();
});
