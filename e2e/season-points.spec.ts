import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser } from './helpers';

/**
 * The leader hunt, around one night. Ana leads on points by finishing first
 * nine times by a little; Luis has the money, from the one night he won big.
 */
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const isoDay = (offsetDays: number) =>
  new Date(NOW + offsetDays * DAY).toISOString().slice(0, 10);

const TEN_NIGHTS = [...Array.from({ length: 9 }, () => [110, 100, 90]), [60, 190, 50]];

async function setup(page: Page, request: APIRequestContext) {
  const seed = await seedGroup(request, `E2E Hunt ${NOW}`, ['Ana', 'Luis', 'Marta'], 100);
  const post = async (url: string, data: object) => {
    const res = await request.post(url, { data });
    expect(res.ok(), await res.text()).toBeTruthy();
    return res.json();
  };
  const dates = { startDate: isoDay(-60), endDate: isoDay(60) };
  const season = await post('/api/seasons', { groupId: seed.groupId, name: 'Season 3', ...dates });
  await post('/api/prize-pools', { groupId: seed.groupId, ...dates });
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Hunt', defaultBuyIn: 100 });

  const record = (offsetDays: number, cashOuts: number[]) =>
    post('/api/sessions', {
      groupId: seed.groupId,
      date: isoDay(offsetDays),
      entries: seed.players.map((p, i) => ({ playerId: p.id, buyIn: 100, cashOut: cashOuts[i] })),
    });
  const recordTen = async () => {
    for (const [index, cashOuts] of TEN_NIGHTS.entries()) await record(index - 20, cashOuts);
  };
  const startNight = (offsetDays = 0): Promise<{ id: string }> =>
    post('/api/live-sessions/start', {
      groupId: seed.groupId,
      date: isoDay(offsetDays),
      startTime: '20:00',
      players: seed.players.map((p) => ({ playerId: p.id, buyIn: 100 })),
    });
  const byPoints = async () => {
    const res = await request.patch(`/api/seasons/${season.id}`, { data: { scoring: 'POINTS' } });
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  return { ...seed, season, record, recordTen, startNight, byPoints };
}

const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true }).first().click();

/** Ana finishes last on the night she is hunted. */
async function finishNight(page: Page) {
  await page.getByRole('button', { name: 'End Session' }).click();
  await page.getByTestId('cashout-input-Ana').fill('50');
  await page.getByTestId('cashout-input-Luis').fill('150');
  await page.getByTestId('cashout-input-Marta').fill('100');
  await page.getByRole('button', { name: 'End Session' }).last().click();
  await expect(page).toHaveURL(/\/settlement$/);
}

const champion = (page: Page) =>
  page.getByText('Champion', { exact: true }).locator('xpath=ancestor::div[contains(@class,"flex-1")]');

test('the leader is hunted on the eleventh night, and one leader is named afterwards', async ({
  page,
  request,
}) => {
  const seed = await setup(page, request);

  await page.goto('/settings');
  const row = page.getByTestId('season-Season 3');
  await row.getByRole('button', { name: 'Switch to points: Season 3' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Switch to points' }).click();
  await expect(row).toContainText('Decided by points');

  await seed.recordTen();
  const night = await seed.startNight();
  await page.goto(`/live/${night.id}`);
  const hunt = page.getByTestId('leader-hunt');
  await expect(hunt).toContainText('Leader to hunt: Ana');
  await expect(hunt).toContainText('29 pts');
  await expect(hunt).toContainText('Finish above them for 1 extra point.');

  await finishNight(page);
  const earned = page.getByTestId('night-points').getByRole('listitem');
  await expect(earned).toHaveText([/Luis.*3 \+ 1 hunt$/, /Marta.*2 \+ 1 hunt$/, /Ana.*1 pt$/]);

  await nav(page, 'Stats');
  await expect(champion(page)).toContainText('Ana');
  await expect(champion(page)).toContainText('30 pts');
  await expect(page.getByTestId('prize-pool-card').getByRole('listitem').first()).toContainText(
    /1.*Ana.*30 pts/
  );

  await nav(page, 'Insights');
  // A season still being played has no Wrapped (D-021).
  await expect(page.getByText("Season 3 isn't over")).toBeVisible();
  await expect(page.getByText(/^Champion of/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Play the show' })).toHaveCount(0);

  // The same night, opened from the archive.
  await page.goto(`/sessions/${night.id}`);
  await expect(earned.first()).toHaveText(/Luis.*3 \+ 1 hunt$/);
});

test('a money season shows none of it', async ({ page, request }) => {
  const seed = await setup(page, request);
  await seed.recordTen();
  const night = await seed.startNight();

  await page.goto(`/live/${night.id}`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('prize-pool-night')).toContainText('$100 in');
  await expect(page.getByTestId('leader-hunt')).toHaveCount(0);

  await finishNight(page);
  await expect(page.getByText('The story of the night')).toBeVisible();
  await expect(page.getByTestId('night-points')).toHaveCount(0);

  await nav(page, 'Insights');
  await expect(page.getByText(/\d pts/)).toHaveCount(0);
});

test('nobody is hunted before the eleventh night, or on a night that is no longer the last', async ({
  page,
  request,
}) => {
  const seed = await setup(page, request);
  await seed.byPoints();
  for (const [index, cashOuts] of TEN_NIGHTS.slice(1).entries()) {
    await seed.record(index - 20, cashOuts);
  }
  const night = await seed.startNight(-5);
  const open = async () => {
    await page.goto(`/live/${night.id}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Current Standings')).toBeVisible();
  };

  await open();
  await expect(page.getByTestId('leader-hunt')).toHaveCount(0);

  // A tenth night before this one starts the hunt; a later one ends it here.
  await seed.record(-6, [110, 100, 90]);
  await open();
  await expect(page.getByTestId('leader-hunt')).toContainText('Leader to hunt: Ana');
  await seed.record(-2, [110, 100, 90]);
  await open();
  await expect(page.getByTestId('leader-hunt')).toHaveCount(0);
});

test('the hunt shows when another phone finished the last night', async ({ page, request }) => {
  const seed = await setup(page, request);
  await seed.byPoints();
  await seed.recordTen();
  const night = await seed.startNight();

  await page.goto('/sessions');
  await expect(page.getByTestId('session-row').first()).toBeVisible();
  await seed.record(-1, [110, 100, 90]);

  // Opened inside the app, whose cached list of nights is the one from before.
  await nav(page, 'Dashboard');
  await page.locator(`a[href="/live/${night.id}"]`).first().click();
  await expect(page.getByTestId('leader-hunt')).toContainText('Leader to hunt: Ana');
  await expect(page.getByTestId('leader-hunt')).toContainText('32 pts');
});

test('nobody is named while the last night is missing from the list', async ({
  page,
  request,
}) => {
  const seed = await setup(page, request);
  await seed.byPoints();
  await seed.recordTen();
  const night = await seed.startNight();
  const last = await seed.record(-1, [110, 100, 90]);

  await page.route(/\/api\/sessions\/groups\//, async (route) => {
    const res = await route.fetch();
    const nights = (await res.json()) as { id: string }[];
    await route.fulfill({ json: nights.filter((n) => n.id !== last.id) });
  });
  await page.goto(`/live/${night.id}`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Current Standings')).toBeVisible();
  await expect(page.getByTestId('leader-hunt')).toHaveCount(0);
});

test('Wrapped crowns the points champion and never claims the money would have', async ({
  page,
  request,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seed = await setup(page, request);
  await seed.byPoints();
  await seed.recordTen();
  const released = await request.patch(`/api/groups/${seed.groupId}`, {
    data: { wrappedEnabled: true },
  });
  expect(released.ok()).toBeTruthy();

  // Nobody sees the show while the season is on, not even by its link.
  await page.goto(`/wrapped/${seed.groupId}?season=${seed.season.id}`);
  await expect(page.getByText('Season 3 isn’t over. Its Wrapped comes out when it ends.')).toBeVisible();
  const ended = await request.patch(`/api/seasons/${seed.season.id}`, { data: { endDate: isoDay(-2) } });
  expect(ended.ok(), await ended.text()).toBeTruthy();

  const slide = (id: string) => page.locator(`.wr-slide:not(.is-leaving)[data-slide="${id}"]`);
  const playTo = async (id: string) => {
    for (let i = 0; i < 40 && !(await slide(id).count()); i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(60);
    }
    return slide(id);
  };

  await page.goto(`/wrapped/${seed.groupId}?season=${seed.season.id}`);
  await page.getByRole('button', { name: 'Deal me in' }).click();
  const podium = await playTo('champion');
  await expect(podium).toContainText('29 pts, and 8 pts clear of everybody else');
  await expect(podium).not.toContainText('$');

  const flashback = await playTo('flashback');
  await expect(flashback).toContainText('Ana led on points from the very first night');
  await expect(flashback).toContainText('Luis won the most money, and it was worth fuck all');
  await expect(flashback).toContainText('Money, not points');
  await expect(flashback).not.toContainText('Erase');

  await page.goto(`/wrapped/${seed.groupId}/${seed.players[1].id}?season=${seed.season.id}`);
  await expect(await playTo('you-money')).toContainText(
    '+$90, but it’s the 21 pts that count: 2nd of 3'
  );
});
