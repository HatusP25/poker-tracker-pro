import { test, expect } from '@playwright/test';
import { seedGroup, selectGroupInBrowser } from './helpers';

/**
 * Seasons through the browser: define one in Settings, then recap it in Insights
 * instead of a calendar year.
 */
test('a group can define a season and recap it', async ({ page, request }) => {
  const seed = await seedGroup(request, `Season Night ${Date.now()}`, ['Alice', 'Bob'], 100);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'Season Night', defaultBuyIn: 100 });

  // A night inside the season we're about to define.
  const created = await request.post('/api/sessions', {
    data: {
      groupId: seed.groupId,
      date: '2026-04-15',
      entries: [
        { playerId: seed.players[0].id, buyIn: 100, cashOut: 160 },
        { playerId: seed.players[1].id, buyIn: 100, cashOut: 40 },
      ],
    },
  });
  expect(created.ok()).toBeTruthy();

  await page.goto('/settings');
  await expect(page.getByText('No seasons yet')).toBeVisible();

  await page.getByLabel('Season name').fill('Spring Run');
  await page.getByLabel('Season start').fill('2026-03-01');
  await page.getByLabel('Season end').fill('2026-05-31');
  await page.getByRole('button', { name: 'Add season' }).click();

  // The closing day must survive the round trip: a UTC-anchored end, displayed local.
  await expect(page.getByTestId('season-Spring Run')).toContainText('Mar 01, 2026');
  await expect(page.getByTestId('season-Spring Run')).toContainText('May 31, 2026');

  // Overlapping seasons are refused, so a night can only belong to one.
  await page.getByLabel('Season name').fill('Clash');
  await page.getByLabel('Season start').fill('2026-05-01');
  await page.getByLabel('Season end').fill('2026-07-01');
  await page.getByRole('button', { name: 'Add season' }).click();
  await expect(page.getByText(/overlaps "Spring Run"/)).toBeVisible();

  // Poker Wrapped can now recap that season.
  await page.goto('/insights');
  // The period picker is the app's own Select now, not a bare <select>, so it
  // opens a listbox rather than taking selectOption.
  const picker = page.getByLabel('Period');
  await expect(picker).toBeVisible();
  await picker.click();
  await page.getByRole('option', { name: 'Spring Run' }).click();

  // The recap now covers the season, not a calendar year. Scope to the card so the
  // assertion can't be satisfied by the (hidden) <option> of the picker itself.
  const recap = page.locator('section', { hasText: 'Poker Wrapped' });
  await expect(recap.getByText('1 night · $200 on the table')).toBeVisible();
  // Alice won the only night in the season, so she takes the superlatives.
  await expect(recap.getByText('Alice').first()).toBeVisible();
});

test('a season that starts before New Year takes its nights out of the old year', async ({
  page,
  request,
}) => {
  const seed = await seedGroup(request, `Early Season ${Date.now()}`, ['Alice', 'Bob'], 100);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'Early Season', defaultBuyIn: 100 });
  const year = new Date().getFullYear();

  // Alice wins the year by 10; Bob wins big on the new season's opening night.
  for (const [date, alice] of [[`${year - 1}-06-01`, 110], [`${year - 1}-12-28`, 20]] as const) {
    const created = await request.post('/api/sessions', {
      data: {
        groupId: seed.groupId,
        date,
        entries: [
          { playerId: seed.players[0].id, buyIn: 100, cashOut: alice },
          { playerId: seed.players[1].id, buyIn: 100, cashOut: 200 - alice },
        ],
      },
    });
    expect(created.ok()).toBeTruthy();
  }
  const season = await request.post('/api/seasons', {
    data: {
      groupId: seed.groupId,
      name: 'New Race',
      startDate: `${year - 1}-12-28`,
      endDate: `${year}-12-31`,
    },
  });
  expect(season.ok()).toBeTruthy();

  await page.goto('/stats');
  const picker = page.getByLabel('Season', { exact: true });
  await expect(picker).toContainText('New Race');
  await expect(page.getByText('+$80', { exact: true }).first()).toBeVisible();

  await picker.click();
  await page.getByRole('option', { name: `${year - 1} season` }).click();
  await expect(page.getByText('+$10', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('+$80', { exact: true })).toHaveCount(0);
});
