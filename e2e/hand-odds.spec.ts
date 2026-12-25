import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser } from './helpers';

const RANKS: Record<string, string> = {
  A: 'ace', K: 'king', Q: 'queen', J: 'jack', T: 'ten', 9: 'nine', 8: 'eight', 7: 'seven', 6: 'six', 5: 'five', 4: 'four', 3: 'three', 2: 'deuce',
};
const SUITS: Record<string, string> = { s: 'Spades', h: 'Hearts', d: 'Diamonds', c: 'Clubs' };

async function deal(page: Page, cards: string) {
  for (const card of cards.split(' ')) {
    await page.getByRole('button', { name: RANKS[card[0]], exact: true }).click();
    await page.getByRole('button', { name: SUITS[card[1]], exact: true }).click();
  }
}

async function openLiveNight(page: Page, request: APIRequestContext, names: string[]) {
  const seed = await seedGroup(request, `E2E Odds ${Date.now()}`, names, 100);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Odds', defaultBuyIn: 100 });
  await page.goto('/live/start');
  for (const name of names) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Start Live Session' }).click();
  await expect(page.getByText('Current Standings')).toBeVisible();
}

test.describe('hand odds on a phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

  test('a bad beat, street by street', async ({ page, request }) => {
    await openLiveNight(page, request, ['Alice', 'Bob', 'Carol']);
    await page.getByRole('button', { name: /Hand odds/ }).click();

    await page.getByRole('button', { name: 'Alice', exact: true }).click();
    await page.getByRole('button', { name: 'Bob', exact: true }).click();
    await deal(page, 'As Ah Kd Kc');
    await expect(page.getByTestId('share-Alice')).toHaveText('81.3%');
    await expect(page.getByTestId('share-Bob')).toHaveText('18.7%');

    // A card in play can't be dealt twice.
    await page.getByRole('button', { name: 'ace', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Spades', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Delete card' }).click();

    // Two flop cards are not a street.
    await deal(page, '2s 7d');
    await expect(page.getByText('Pre-flop odds until the whole flop is in.')).toBeVisible();
    await expect(page.getByTestId('share-Alice')).toHaveText('81.3%');

    await deal(page, '3c 9h');
    await expect(page.getByTestId('odds-Bob')).toContainText('2 outs to get ahead: K♠ K♥');

    await deal(page, 'Ks');
    await expect(page.getByTestId('share-Bob')).toHaveText('100%');
    await expect(page.getByTestId('odds-verdict')).toContainText('Bad beat! Alice was 95% on the turn');
    await expect(page.getByTestId('street-table')).toContainText('81.3%');

    // Closing keeps the hand; correcting the river changes the result.
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: /Back to the hand/ }).click();
    await page.getByRole('button', { name: 'River: king of spades' }).click();
    await deal(page, 'Js');
    await expect(page.getByTestId('share-Alice')).toHaveText('100%');

    // Starting over by accident can be undone.
    await page.getByRole('button', { name: 'New hand' }).click();
    await expect(page.getByTestId('odds-verdict')).toHaveText('Tap who’s in the hand.');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByTestId('share-Alice')).toHaveText('100%');
  });

  test('recovers when the calculation fails', async ({ page, request }) => {
    await openLiveNight(page, request, ['Alice', 'Bob']);
    await page.context().route(/odds\.worker/, (route) => route.abort());
    await page.getByRole('button', { name: /Hand odds/ }).click();
    await page.getByRole('button', { name: 'Alice', exact: true }).click();
    await page.getByRole('button', { name: 'Bob', exact: true }).click();
    await deal(page, 'As Ah Kd Kc');
    await expect(page.getByTestId('odds-verdict')).toContainText('Couldn’t work out the odds');

    await page.context().unroute(/odds\.worker/);
    await page.getByRole('button', { name: 'Bob, card 2: king of clubs' }).click();
    await deal(page, 'Ks');
    await expect(page.getByTestId('share-Alice')).toHaveText(/%/);
    // Back to the very hand that failed.
    await page.getByRole('button', { name: 'Bob, card 2: king of spades' }).click();
    await deal(page, 'Kc');
    await expect(page.getByTestId('share-Alice')).toHaveText('81.3%');
    await expect(page.getByTestId('odds-verdict')).toContainText('Alice is 81% to win');
  });

  test('a browser that cannot start the worker keeps the night usable', async ({ page, request }) => {
    await page.addInitScript(() => {
      window.Worker = class {
        constructor() {
          throw new Error('Workers are blocked');
        }
      } as unknown as typeof Worker;
    });
    await openLiveNight(page, request, ['Alice', 'Bob']);
    await page.getByRole('button', { name: /Hand odds/ }).click();
    await page.getByRole('button', { name: 'Alice', exact: true }).click();
    await page.getByRole('button', { name: 'Bob', exact: true }).click();
    await deal(page, 'As Ah Kd Kc');
    await expect(page.getByTestId('odds-verdict')).toContainText('Couldn’t work out the odds');
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByTestId('standing-Alice')).toBeVisible();
  });

  test('cards can be typed', async ({ page, request }) => {
    await openLiveNight(page, request, ['Alice', 'Bob']);
    await page.getByRole('button', { name: /Hand odds/ }).click();
    await page.getByRole('button', { name: 'Alice', exact: true }).click();
    await page.getByRole('button', { name: 'Bob', exact: true }).click();
    await page.getByRole('button', { name: 'ace', exact: true }).focus();
    await page.keyboard.type('asahkd');
    await expect(page.getByTestId('next-card')).toHaveText('Next: Bob, card 2');
    await page.keyboard.type('kc');
    await expect(page.getByTestId('share-Alice')).toHaveText('81.3%');
  });

  test('nothing overflows with four players in', async ({ page, request }) => {
    await openLiveNight(page, request, ['Alice', 'Bob', 'Carol', 'Maximiliano Fernández de la Torre']);
    await page.getByRole('button', { name: /Hand odds/ }).click();
    for (const name of ['Alice', 'Bob', 'Carol', 'Maximiliano Fernández de la Torre']) {
      await page.getByRole('button', { name, exact: true }).click();
    }
    await deal(page, 'As Kd Ah Kc 7s 2d Td Tc Qs Jh 4c');
    await expect(page.getByTestId('share-Carol')).toHaveText(/%/);
    // The slot being filled is never left below the fold.
    await page.getByRole('button', { name: 'New hand' }).click();
    for (const name of ['Alice', 'Bob', 'Carol', 'Maximiliano Fernández de la Torre']) {
      await page.getByRole('button', { name, exact: true }).click();
    }
    await deal(page, 'As Kd Ah Kc 7s 2d Td');
    await expect(page.getByRole('button', { name: /^Maximiliano.*card 2/ })).toBeInViewport({ ratio: 1 });
    await deal(page, 'Tc Qs Jh 4c');

    const overflow = await page.getByRole('dialog').evaluate((dialog) =>
      [dialog, ...dialog.querySelectorAll('div')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'hidden')
        .map((el) => el.className)
    );
    expect(overflow).toEqual([]);
  });
});

test.describe('hand odds page', () => {
  const people = (n: number) => Array.from({ length: n }, (_, i) => `Player ${String.fromCharCode(65 + i)}`);

  test('works on a phone with no live night, group players and guests', async ({ page, request }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const seed = await seedGroup(request, `E2E Odds page ${Date.now()}`, people(14), 100);
    await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Odds page', defaultBuyIn: 100 });
    const writes: string[] = [];
    page.on('request', (r) => r.method() !== 'GET' && writes.push(r.url()));

    await page.goto('/');
    await page.getByRole('button', { name: 'More destinations' }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Odds' }).click();
    await expect(page.getByRole('heading', { name: 'Hand odds' })).toBeVisible();

    // A big group is folded, but everybody is reachable.
    await expect(page.getByRole('button', { name: /^Player /, exact: false })).toHaveCount(10);
    await page.getByRole('button', { name: '+4 more' }).click();
    await page.getByRole('button', { name: 'Player N', exact: true }).click();
    await page.getByRole('button', { name: 'Guest', exact: true }).click();
    await page.getByRole('button', { name: 'Guest', exact: true }).click();
    await page.getByRole('button', { name: 'Guest', exact: true }).click();

    // The slot being filled stays visible between the header and the pinned pad.
    await deal(page, 'As Ah Kd Kc 7s 2d Td');
    const slot = (await page.getByRole('button', { name: /^Guest 3, card 2/ }).boundingBox())!;
    const pad = (await page.getByRole('group', { name: 'Card pad' }).boundingBox())!;
    const header = (await page.getByRole('banner').boundingBox())!;
    expect(slot.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(slot.y + slot.height).toBeLessThanOrEqual(pad.y);
    const nav = (await page.getByRole('navigation', { name: 'Main' }).last().boundingBox())!;
    expect(pad.y + pad.height).toBeLessThanOrEqual(nav.y);

    // Drop two guests: aces against kings, the same number as on the live screen.
    await page.getByRole('button', { name: 'Guest 2', exact: true }).click();
    await page.getByRole('button', { name: 'Guest 3', exact: true }).click();
    await expect(page.getByTestId('share-Player N')).toHaveText('81.3%');
    await expect(page.getByTestId('share-Guest 1')).toHaveText('18.7%');

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    expect(writes).toEqual([]);
  });

  test('every destination still fits in the desktop header', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const seed = await seedGroup(request, `E2E Odds nav ${Date.now()}`, ['Alice'], 100);
    await selectGroupInBrowser(page, { id: seed.groupId, name: 'Los Jueves de Poker', defaultBuyIn: 100 });
    await page.goto('/odds');
    const list = page.getByRole('navigation', { name: 'Main' }).first().getByRole('list');
    await expect(list.getByRole('link', { name: 'Settings' })).toBeVisible();
    expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
});
