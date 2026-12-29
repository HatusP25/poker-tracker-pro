import { test, expect } from '@playwright/test';

test('production stack boots: API health + SPA shell render', async ({ page, request }) => {
  // API is up and reports healthy.
  const health = await request.get('/api/health');
  expect(health.ok()).toBeTruthy();
  expect((await health.json()).status).toBe('OK');

  // SPA serves and mounts (group selection is the entry point with no group set).
  await page.goto('/groups');
  await expect(page.getByText('Select Poker Group')).toBeVisible();
});

test('a phone asks for the page again after a deploy, and keeps the bundles', async ({ request }) => {
  for (const path of ['/', '/index.html', '/stats/standings']) {
    const res = await request.get(path);
    expect(res.headers()['cache-control'], path).toBe('no-cache');
  }
  const html = await (await request.get('/')).text();
  const bundle = html.match(/\/assets\/[^"]+\.js/)![0];
  expect((await request.get(bundle)).headers()['cache-control']).toContain('immutable');
});
