import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser, type SeededGroup } from './helpers';

/**
 * A season decided by points, through the browser. The nights are chosen so that
 * money and points crown different players: Ana has one huge night, Luis wins
 * the other two by a little.
 */
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const isoDay = (offsetDays: number) =>
  new Date(NOW + offsetDays * DAY).toISOString().slice(0, 10);

const NIGHTS = [
  [190, 60, 50],
  [90, 110, 100],
  [90, 110, 100],
];

async function setup(page: Page, request: APIRequestContext, scoring: 'MONEY' | 'POINTS') {
  const seed = await seedGroup(request, `E2E Points ${NOW}`, ['Ana', 'Luis', 'Marta'], 100);
  const post = async (url: string, data: object) => {
    const res = await request.post(url, { data });
    expect(res.ok(), await res.text()).toBeTruthy();
    return res.json();
  };
  const dates = { startDate: isoDay(-60), endDate: isoDay(60) };
  await post('/api/seasons', { groupId: seed.groupId, name: 'Season 3', ...dates, scoring });
  await post('/api/prize-pools', { groupId: seed.groupId, ...dates });
  for (const [index, cashOuts] of NIGHTS.entries()) {
    await post('/api/sessions', {
      groupId: seed.groupId,
      date: isoDay(index - 10),
      entries: seed.players.map((p, i) => ({ playerId: p.id, buyIn: 100, cashOut: cashOuts[i] })),
    });
  }
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Points', defaultBuyIn: 100 });
  return { ...seed, post };
}

/** The Race for #1's headline, once it has somebody to name. */
const NAMES_A_LEADER = /has held #1|just took #1|is back on top/;

const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true }).first().click();

/** The podium card of whoever is first. */
const champion = (page: Page) =>
  page.getByText('Champion', { exact: true }).locator('xpath=ancestor::div[contains(@class,"flex-1")]');

const sortOptions = async (page: Page) => {
  await page.getByRole('combobox').nth(1).click();
  const labels = await page.getByRole('option').allTextContents();
  await page.keyboard.press('Escape');
  return labels;
};

test('switching a season to points names one leader everywhere, and back again', async ({
  page,
  request,
}) => {
  const seed: SeededGroup = await setup(page, request, 'MONEY');

  await page.goto('/stats/standings');
  await expect(champion(page)).toContainText('Ana');
  await expect(page.getByText(/ranked by total balance/)).toBeVisible();
  expect(await sortOptions(page)).not.toContain('Points');

  await nav(page, 'Settings');
  const row = page.getByTestId('season-Season 3');
  await expect(row).toContainText('Decided by money');
  // A new season is offered what the latest one uses.
  await expect(page.getByLabel('Decided by')).toHaveText('Money');
  // Slow enough that the dialog is gone before the season is saved.
  await page.route(/\/api\/seasons\/[^/]+$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await row.getByRole('button', { name: 'Switch to points: Season 3' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('This recounts the whole season.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Switch to points' }).click();
  await expect(row).toContainText('Decided by points');
  // The button is relabelled in place, so the keyboard stays where it was.
  await expect(row.getByRole('button', { name: 'Switch to money: Season 3' })).toBeFocused();
  await expect(page.getByLabel('Decided by')).toHaveText('Points');

  await nav(page, 'Stats');
  await expect(page.getByText(/ranked by points/)).toBeVisible();
  await expect(champion(page)).toContainText('Luis');
  await expect(champion(page)).toContainText('8 pts');
  await expect(champion(page)).toContainText('-$20');
  await expect(page.getByTestId('prize-pool-card').getByRole('listitem').first()).toContainText(
    /1.*Luis.*8 pts.*-\$20/
  );
  expect((await sortOptions(page))[0]).toBe('Points');

  // Points belong to the season and to nothing else.
  await page.getByLabel('Season', { exact: true }).click();
  await page.getByRole('option', { name: 'All time' }).click();
  await expect(champion(page)).toContainText('Ana');
  await expect(page.getByText(/\d pts/)).toHaveCount(0);
  expect(await sortOptions(page)).not.toContain('Points');

  await nav(page, 'Dashboard');
  await expect(page.getByText('Clear of Ana by 3 pts across 3 nights.')).toBeVisible();

  await page.goto('/insights');
  await expect(page.getByText('Luis has held #1 for 2 nights')).toBeVisible();

  await page.goto(`/stats/player/${seed.players[1].id}`);
  await expect(page.getByText('Season 3 points')).toBeVisible();
  await expect(page.getByText(/#1 · -\$20\.00 across 3 nights/)).toBeVisible();

  await page.goto('/settings');
  await row.getByRole('button', { name: 'Switch to money: Season 3' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Switch to money' }).click();
  await expect(row).toContainText('Decided by money');
  await nav(page, 'Stats');
  await expect(champion(page)).toContainText('Ana');
  await expect(champion(page)).toContainText('+$70');
  await expect(page.getByText(/\d pts/)).toHaveCount(0);
});

test('a night finished in the app counts on Standings without a reload', async ({
  page,
  request,
}) => {
  const seed = await setup(page, request, 'POINTS');
  const live = await seed.post('/api/live-sessions/start', {
    groupId: seed.groupId,
    date: isoDay(0),
    startTime: '20:00',
    players: seed.players.map((p) => ({ playerId: p.id, buyIn: 100 })),
  });

  await page.goto('/stats/standings');
  await expect(champion(page)).toContainText('8 pts');

  await nav(page, 'Dashboard');
  await page.locator(`a[href="/live/${live.id}"]`).first().click();
  await page.getByRole('button', { name: 'End Session' }).click();
  await page.getByTestId('cashout-input-Ana').fill('50');
  await page.getByTestId('cashout-input-Luis').fill('150');
  await page.getByTestId('cashout-input-Marta').fill('100');
  await page.getByRole('button', { name: 'End Session' }).last().click();
  await expect(page).toHaveURL(/\/settlement$/);

  await nav(page, 'Stats');
  await expect(champion(page)).toContainText('Luis');
  await expect(champion(page)).toContainText('11 pts');
});

test('no money ranking shows while the seasons are still loading', async ({ page, request }) => {
  const seed = await setup(page, request, 'POINTS');
  /** Opens a page with every night in and the seasons still on their way. */
  const openWithoutSeasons = async (path: string) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/api\/seasons/, async (route) => {
      await held;
      await route.continue();
    });
    const nights = page.waitForResponse(/\/api\/sessions\/groups\//);
    await page.goto(path);
    await (await nights).finished();
    await page.waitForTimeout(500);
    return release;
  };

  let release = await openWithoutSeasons('/insights');
  await expect(page.getByRole('heading', { name: 'The Race for #1' })).toBeVisible();
  await expect(page.getByText(NAMES_A_LEADER)).toHaveCount(0);
  release();
  await expect(page.getByText('Luis has held #1 for 2 nights')).toBeVisible();

  release = await openWithoutSeasons(`/stats/player/${seed.players[1].id}`);
  await expect(page.getByText(/season balance/)).toHaveCount(0);
  release();
  await expect(page.getByText('Season 3 points')).toBeVisible();
});

test('changing season never leaves last place on the podium', async ({ page, request }) => {
  await setup(page, request, 'POINTS');
  await page.goto('/stats/standings');
  await expect(champion(page)).toContainText('Luis');
  await page.getByRole('button', { name: 'Sort ascending' }).click();
  await expect(page.getByText(/lowest first/)).toBeVisible();

  await page.getByLabel('Season', { exact: true }).click();
  await page.getByRole('option', { name: 'All time' }).click();
  await expect(champion(page)).toContainText('Ana');
  await expect(page.getByText(/lowest first/)).toHaveCount(0);
});

test('correcting an old night names one new champion everywhere, without a reload', async ({
  page,
  request,
}) => {
  const seed = await setup(page, request, 'POINTS');
  const record = (offsetDays: number, cashOuts: number[]) =>
    seed.post('/api/sessions', {
      groupId: seed.groupId,
      date: isoDay(offsetDays),
      entries: seed.players.map((p, i) => ({ playerId: p.id, buyIn: 100, cashOut: cashOuts[i] })),
    });
  // Luis leads Ana 17 to 15 because of the first of these. Without it they are
  // level, and Ana has won more nights.
  const wrong = await record(-7, [90, 110, 100]);
  for (const day of [-6, -5, -4]) await record(day, [110, 100, 90]);

  const namesEverywhere = async (name: string, points: string) => {
    await nav(page, 'Stats');
    await expect(champion(page)).toContainText(name);
    await expect(champion(page)).toContainText(points);
    await nav(page, 'Insights');
    await expect(page.getByText(NAMES_A_LEADER)).toContainText(name);
  };

  await page.goto('/');
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));
  await namesEverywhere('Luis', '17 pts');

  await nav(page, 'Sessions');
  // Newest first, so three nights sit above it.
  await page.getByTestId('session-row').nth(3).click();
  await expect(page).toHaveURL(new RegExp(`/sessions/${wrong.id}$`));
  await page.getByRole('button', { name: 'Move to Trash' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /trash|delete/i }).click();
  await expect(page).toHaveURL(/\/sessions$/);
  await namesEverywhere('Ana', '14 pts');

  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true);
});

test('points that cannot be loaded are not replaced by a money ranking', async ({
  page,
  request,
}) => {
  const seed = await setup(page, request, 'POINTS');
  await page.route(/\/api\/stats\/seasons\//, (route) => route.fulfill({ status: 500, json: {} }));

  await page.goto('/stats/standings');
  await expect(page.getByRole('alert')).toContainText("The points couldn't be loaded");
  await expect(page.getByText('Champion', { exact: true })).toHaveCount(0);

  // Two cards still have the money to show, so they say what is missing.
  await page.goto(`/stats/player/${seed.players[1].id}`);
  await expect(page.getByText("Points didn't load")).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Luis' }).click();
  await expect(page.getByText(/across 3 nights · Season 3 · Points didn't load/)).toBeVisible();

  await page.goto('/stats/player');
  await expect(page.getByText('Whose card?')).toBeVisible();
  await expect(page.getByText("Points didn't load")).toHaveCount(1);

  await page.goto('/insights');
  await expect(page.getByText("The points couldn't be loaded")).toBeVisible();
  await expect(page.getByText(NAMES_A_LEADER)).toHaveCount(0);

  await page.goto('/stats/standings');
  await expect(page.getByRole('alert')).toContainText("The points couldn't be loaded");
  await page.unroute(/\/api\/stats\/seasons\//);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(champion(page)).toContainText('Luis');
});

for (const scoring of ['POINTS', 'MONEY'] as const) {
  test(`seasons that cannot be loaded are not replaced by the calendar year (${scoring})`, async ({
    page,
    request,
  }) => {
    const seed = await setup(page, request, scoring);
    const leader = scoring === 'POINTS' ? 'Luis' : 'Ana';
    await page.route(/\/api\/seasons/, (route) => route.fulfill({ status: 500, json: {} }));
    const failed = page.getByText("The seasons couldn't be loaded");

    await page.goto('/stats/standings');
    await expect(page.getByRole('alert')).toContainText("The seasons couldn't be loaded");
    await expect(page.getByText('Champion', { exact: true })).toHaveCount(0);
    // A plain range needs no season.
    for (const range of ['All time', 'This month']) {
      await page.getByLabel('Season', { exact: true }).click();
      await page.getByRole('option', { name: range }).click();
      await expect(failed).toHaveCount(0);
      await expect(page.getByText(new RegExp(`^${range} · `))).toBeVisible();
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'Luis' }).click();
    await expect(page.getByText("The seasons couldn't be loaded", { exact: true })).toBeVisible();
    await expect(page.getByText(/Open the standings to try again/)).toBeVisible();
    await expect(page.getByText(/Clear of|across 3 nights · /)).toHaveCount(0);

    await page.goto('/stats/player');
    await expect(page.getByText('Whose card?')).toBeVisible();
    await expect(failed).toHaveCount(1);
    await expect(page.getByText(/3 nights ·/)).toHaveCount(0);

    await page.goto(`/stats/player/${seed.players[1].id}`);
    await expect(page.getByRole('alert')).toContainText("The seasons couldn't be loaded");
    await expect(page.getByText(/season balance/)).toHaveCount(0);
    await page.getByLabel('Season', { exact: true }).click();
    await page.getByRole('option', { name: 'All time' }).click();
    await expect(page.getByText('Career balance')).toBeVisible();

    await page.goto('/insights');
    await expect(failed).toBeVisible();
    await expect(page.getByText(NAMES_A_LEADER)).toHaveCount(0);
    await expect(page.getByText('No recap without the seasons')).toBeVisible();
    await expect(page.getByText(/^(Champion of|Nothing played in)/)).toHaveCount(0);
    await page.unroute(/\/api\/seasons/);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText(NAMES_A_LEADER)).toContainText(leader);
  });
}

test('seasons already loaded still count when refreshing them fails', async ({ page, request }) => {
  const seed = await setup(page, request, 'POINTS');
  await seed.post('/api/seasons', {
    groupId: seed.groupId,
    name: 'Season 2',
    startDate: isoDay(-90),
    endDate: isoDay(-61),
  });
  await page.goto('/settings');
  await expect(page.getByTestId('season-Season 3')).toContainText('Decided by points');

  // The old season is removed, and the refresh after it fails.
  let refused = 0;
  await page.route(/\/api\/seasons\/groups?\//, (route) => {
    refused += 1;
    return route.fulfill({ status: 500, json: {} });
  });
  await page.getByRole('button', { name: 'Remove Season 2' }).click();
  await expect.poll(() => refused).toBeGreaterThan(1);

  await nav(page, 'Stats');
  await expect(champion(page)).toContainText('Luis');
  await expect(champion(page)).toContainText('8 pts');
  await expect(page.getByText("The seasons couldn't be loaded")).toHaveCount(0);
});

test('what another phone changed counts on the next page, without a reload', async ({
  page,
  request,
}) => {
  const seed = await setup(page, request, 'MONEY');
  await page.goto('/stats/standings');
  await expect(champion(page)).toContainText('Ana');

  // Another phone switches the season to points and adds a night.
  const seasons = await (await request.get(`/api/seasons/groups/${seed.groupId}/seasons`)).json();
  const switched = await request.patch(`/api/seasons/${seasons[0].id}`, { data: { scoring: 'POINTS' } });
  expect(switched.ok()).toBeTruthy();
  await seed.post('/api/sessions', {
    groupId: seed.groupId,
    date: isoDay(-2),
    entries: seed.players.map((p, i) => ({ playerId: p.id, buyIn: 100, cashOut: [90, 110, 100][i] })),
  });

  await nav(page, 'Dashboard');
  await nav(page, 'Stats');
  await expect(champion(page)).toContainText('Luis');
  await expect(champion(page)).toContainText('11 pts');
  await expect(page.getByText(/4 nights · ranked by points/)).toBeVisible();
});

test('the recap follows a night another phone adds to a finished season', async ({ page, request }) => {
  const seed = await setup(page, request, 'POINTS');
  const seasons = await (await request.get(`/api/seasons/groups/${seed.groupId}/seasons`)).json();
  const ended = await request.patch(`/api/seasons/${seasons[0].id}`, { data: { endDate: isoDay(-2) } });
  expect(ended.ok(), await ended.text()).toBeTruthy();
  const recap = page.getByText('Champion of Season 3').locator('..');
  await page.goto('/insights');
  await expect(recap).toContainText('Luis');
  await nav(page, 'Dashboard');

  for (const day of [-4, -3, -2]) {
    await seed.post('/api/sessions', {
      groupId: seed.groupId,
      date: isoDay(day),
      entries: seed.players.map((p, i) => ({ playerId: p.id, buyIn: 100, cashOut: [120, 80, 100][i] })),
    });
  }

  await nav(page, 'Insights');
  await expect(recap).toContainText('Ana');
});
