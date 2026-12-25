import { test, expect } from '@playwright/test';
import { seedGroup, selectGroupInBrowser } from './helpers';

// A rendering error used to unmount the whole app and leave a blank screen.
test('a page that breaks leaves the navigation working', async ({ page, request }) => {
  const seed = await seedGroup(request, `E2E Crash ${Date.now()}`, ['Alice', 'Bob'], 100);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Crash', defaultBuyIn: 100 });

  // An entry with no buy-in is something the live page cannot draw.
  await page.route(/\/api\/live-sessions\/broken/, (route) =>
    route.fulfill({
      json: { session: { id: 'broken', status: 'IN_PROGRESS', date: '2026-01-01', startTime: '20:00', entries: [{ id: 'x' }] } },
    })
  );
  await page.goto('/live/broken');
  await expect(page.getByText('This page broke')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible();

  await page.getByRole('link', { name: 'Sessions' }).first().click();
  await expect(page).toHaveURL(/\/sessions$/);
  await expect(page.getByText('This page broke')).toBeHidden();
});
