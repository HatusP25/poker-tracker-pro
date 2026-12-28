import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { seedGroup, selectGroupInBrowser } from './helpers';

const RANKS: Record<string, string> = {
  A: 'ace', K: 'king', Q: 'queen', J: 'jack', T: 'ten', 9: 'nine', 8: 'eight', 7: 'seven', 6: 'six', 5: 'five', 4: 'four', 3: 'three', 2: 'deuce',
};
const SUITS: Record<string, string> = { s: 'Spades', h: 'Hearts', d: 'Diamonds', c: 'Clubs' };

export async function deal(page: Page, cards: string) {
  for (const card of cards.split(' ')) {
    await page.getByRole('button', { name: RANKS[card[0]], exact: true }).click();
    await page.getByRole('button', { name: SUITS[card[1]], exact: true }).click();
  }
}

export async function openLiveNight(page: Page, request: APIRequestContext, names: string[]) {
  const seed = await seedGroup(request, `E2E Odds ${Date.now()}`, names, 100);
  await selectGroupInBrowser(page, { id: seed.groupId, name: 'E2E Odds', defaultBuyIn: 100 });
  await page.goto('/live/start');
  for (const name of names) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Start Live Session' }).click();
  await expect(page.getByText('Current Standings')).toBeVisible();
  return seed;
}
