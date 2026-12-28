import { test, expect, type Page } from '@playwright/test';
import { deal, openLiveNight } from './handHelpers';

const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(5000); // toasts and transitions
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

/** Alice's aces against Bob's kings, with the river still to come. */
async function dealAcesAgainstKings(page: Page, river: string) {
  await page.getByRole('button', { name: 'Alice', exact: true }).click();
  await page.getByRole('button', { name: 'Bob', exact: true }).click();
  await deal(page, `As Ah Kd Kc 2s 7d 3c 9h ${river}`);
}

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

test.describe('saved hands on a phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

  test('save two hands, end the night, and see the Hand of the Night', async ({ page, request }) => {
    await openLiveNight(page, request, ['Alice', 'Bob', 'Carol']);
    const nightId = page.url().split('/live/')[1];
    await page.getByRole('button', { name: /Hand odds/ }).click();
    const save = page.getByRole('button', { name: 'Save hand' });

    await dealAcesAgainstKings(page, 'Ks');
    // Nobody is asked to save without saying when the money went in.
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Pre-flop', exact: true }).click();
    await page.getByLabel(/^Pot in \$/).fill('999');
    await expect(page.getByText(/more than everybody has bought in/)).toBeVisible();
    await page.getByLabel(/^Pot in \$/).fill('180');
    await expect(page.getByTestId('share-Bob')).toHaveText('100%');
    await expect(save).toBeInViewport({ ratio: 1 });
    await shot(page, '1-save');
    await save.click();
    await expect(page.getByText('Saved to the night')).toBeVisible();
    await shot(page, '2-saved');

    // Fixing a card makes it another hand; putting it back is the saved one again.
    await page.getByRole('button', { name: 'River: king of spades' }).click();
    await deal(page, 'Js');
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'River: jack of spades' }).click();
    await deal(page, 'Ks');
    await expect(page.getByText('Saved to the night')).toBeVisible();

    await page.getByRole('button', { name: 'Next hand' }).click();
    await dealAcesAgainstKings(page, 'Js');
    await page.getByRole('button', { name: 'No all-in' }).click();
    await save.click();
    await expect(page.getByText('Saved to the night')).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();

    await expect(page.getByText('2 saved')).toBeVisible();
    await expect(page.getByText('Hand of the Night')).toHaveCount(0);
    await noSidewaysScroll(page);
    await page.getByText('The hands', { exact: true }).evaluate((el) => el.scrollIntoView());
    await shot(page, '3-live');

    const { session } = await (await request.get(`/api/live-sessions/${nightId}`)).json();
    const cashOuts = session.entries.map((e: { playerId: string; buyIn: number }) => ({ playerId: e.playerId, cashOut: e.buyIn }));
    expect((await request.post(`/api/live-sessions/${nightId}/end`, { data: { endTime: '23:00', cashOuts } })).ok()).toBe(true);

    for (const path of [`/live/${nightId}/settlement`, `/sessions/${nightId}`]) {
      await page.goto(path);
      const best = page.getByTestId('hand-of-the-night');
      await expect(best).toContainText('$180 pot');
      await expect(best).toContainText('81.3% → 0%');
      await expect(best).toContainText('Bad beat! Alice was 95% on the turn');
      await noSidewaysScroll(page);
    }
    await page.getByTestId('hand-of-the-night').scrollIntoViewIfNeeded();
    await page.getByText('The hands', { exact: true }).evaluate((el) => el.scrollIntoView());
    await shot(page, '4-night');

    // Deleting asks first, and the crown moves on.
    await page.getByTestId('hand-of-the-night').getByRole('button', { name: /Delete the hand/ }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('2 saved')).toBeVisible();
    await page.getByTestId('hand-of-the-night').getByRole('button', { name: /Delete the hand/ }).click();
    await page.getByRole('button', { name: 'Delete hand', exact: true }).click();
    await expect(page.getByText('1 saved')).toBeVisible();
    await expect(page.getByTestId('hand-of-the-night')).toContainText('No all-in');
  });

  test('a failed save keeps the hand and can be tried again', async ({ page, request }) => {
    await openLiveNight(page, request, ['Alice', 'Bob']);
    await page.getByRole('button', { name: /Hand odds/ }).click();
    await dealAcesAgainstKings(page, 'Ks');
    await page.getByRole('button', { name: 'Turn', exact: true }).click();
    await page.getByLabel(/^Pot in/).fill('50');

    await page.route('**/hands', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
    await page.getByRole('button', { name: 'Save hand' }).click();
    await expect(page.getByText('Couldn’t save the hand. Try again.')).toBeVisible();
    await expect(page.getByLabel(/^Pot in/)).toHaveValue('50');

    await page.unroute('**/hands');
    await page.getByRole('button', { name: 'Save hand' }).click();
    await expect(page.getByText('Saved to the night')).toBeVisible();
  });

  test('a viewer sees the hands but cannot save or delete', async ({ page, request }) => {
    const { players } = await openLiveNight(page, request, ['Alice', 'Bob']);
    const nightId = page.url().split('/live/')[1];
    const saved = await request.post(`/api/sessions/${nightId}/hands`, {
      data: {
        board: '2s7d3c9hKs',
        seats: [{ playerId: players[0].id, cards: 'AsAh' }, { playerId: players[1].id, cards: 'KdKc' }],
        allInStreet: 'river',
      },
    });
    expect(saved.status()).toBe(201);
    await page.addInitScript(() => localStorage.setItem('userRole', 'VIEWER'));
    await page.reload();

    await page.getByTestId('saved-hand').getByRole('button', { name: /Bob beat Alice/ }).click();
    await expect(page.getByTestId('saved-hand')).toContainText('every card out, and Bob had it');
    await expect(page.getByRole('button', { name: /Delete the hand/ })).toHaveCount(0);
    await page.getByRole('button', { name: /Hand odds/ }).click();
    await dealAcesAgainstKings(page, 'Js');
    await expect(page.getByTestId('share-Alice')).toHaveText('100%');
    await expect(page.getByRole('button', { name: 'Save hand' })).toHaveCount(0);
  });

  test('without the calculator the saved cards still show', async ({ page, request }) => {
    const { players } = await openLiveNight(page, request, ['Alice', 'Bob']);
    const nightId = page.url().split('/live/')[1];
    const seats = [{ playerId: players[0].id, cards: 'AsAh' }, { playerId: players[1].id, cards: 'KdKc' }];
    for (const board of ['2s7d3c9hKs', '2s7d3c9hJs']) {
      const res = await request.post(`/api/sessions/${nightId}/hands`, { data: { board, seats, allInStreet: null, pot: 30 } });
      expect(res.status()).toBe(201);
    }
    await page.addInitScript(() => {
      window.Worker = class {
        constructor() {
          throw new Error('Workers are blocked');
        }
      } as unknown as typeof Worker;
    });
    await page.reload();
    await expect(page.getByTestId('saved-hand')).toHaveCount(2);
    await expect(page.getByTestId('saved-hand').first()).toContainText('Alice v Bob');
    await page.getByTestId('saved-hand').first().getByRole('button').click();
    await expect(page.getByTestId('saved-hand').first()).toContainText('$30 pot');
    await expect(page.getByTestId('saved-hand').first().getByRole('img', { name: / of (spades|hearts|diamonds|clubs)/ })).toHaveCount(9);
    await expect(page.getByTestId('saved-hand').first()).not.toContainText('…');
    await expect(page.getByTestId('standing-Alice')).toBeVisible();
  });
});

test('a night with fifty hands stays short until asked', async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const { players } = await openLiveNight(page, request, ['Alice', 'Bob']);
  const nightId = page.url().split('/live/')[1];
  const seats = [{ playerId: players[0].id, cards: 'AsAh' }, { playerId: players[1].id, cards: 'KdKc' }];
  // One turn doesn't leave fifty rivers, so the turn moves too. Pots of 1 to 50.
  const rivers = [...'23456789TJQ'].flatMap((r) => [...'hc'].map((s) => r + s)).filter((c) => c !== '3c');
  for (let i = 0; i < 50; i++) {
    const board = `2s7d3c${['4d', '5d', '6d'][Math.floor(i / 20)]}${rivers[i % 20]}`;
    const res = await request.post(`/api/sessions/${nightId}/hands`, { data: { board, seats, allInStreet: 'preflop', pot: i + 1 } });
    expect(res.status()).toBe(201);
  }
  const cashOuts = players.map((p) => ({ playerId: p.id, cashOut: 100 }));
  expect((await request.post(`/api/live-sessions/${nightId}/end`, { data: { endTime: '23:00', cashOuts } })).ok()).toBe(true);

  await page.goto(`/live/${nightId}/settlement`);
  await expect(page.getByTestId('hand-of-the-night')).toContainText('$50 pot');
  await expect(page.getByTestId('saved-hand')).toHaveCount(5);
  await expect(page.getByTestId('saved-hand').first()).toContainText('$49');
  await expect(page.getByTestId('saved-hand').first()).toContainText('won from');
  await page.getByRole('button', { name: 'Show all 50 hands' }).click();
  await expect(page.getByTestId('saved-hand')).toHaveCount(49);
  await expect(page.getByTestId('saved-hand').last()).toContainText('$1');
  await noSidewaysScroll(page);
});

test('the hand odds page has nowhere to save', async ({ page, request }) => {
  await openLiveNight(page, request, ['Alice', 'Bob']);
  await page.goto('/odds');
  await dealAcesAgainstKings(page, 'Ks');
  await expect(page.getByTestId('share-Bob')).toHaveText('100%');
  await expect(page.getByRole('button', { name: 'Save hand' })).toHaveCount(0);
});
