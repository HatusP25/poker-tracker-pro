import { describe, it, expect } from 'vitest';
import { parseCards, type Card } from './cards';
import { allStreets } from './equity';
import { formatShare, savedVerdict, verdict } from './verdict';

const say = (names: string[], h: string[], b: string) =>
  verdict(allStreets(h.map((s) => parseCards(s) as [Card, Card]), parseCards(b)), names);

describe('verdict', () => {
  it('calls a coin flip', () => {
    expect(say(['Ana', 'Beto'], ['As Kd', '8h 8c'], '')).toMatch(/coin flip/i);
  });

  it('names the leader', () => {
    expect(say(['Ana', 'Beto'], ['As Ah', 'Kd Kc'], '')).toMatch(/^Ana .*81%/);
  });

  it('says who is drawing dead', () => {
    expect(say(['Ana', 'Beto'], ['As Ah', 'Kd Kc'], 'Ac Ad 7c 2d')).toMatch(/Beto is drawing dead/);
  });

  it('calls a bad beat, with the street it was lost from', () => {
    const line = say(['Ana', 'Beto'], ['As Ah', 'Kd Kc'], '2s 7d 3c 9h Ks');
    expect(line).toMatch(/bad beat/i);
    expect(line).toMatch(/Ana was 95% on the turn/);
    expect(line).toMatch(/Beto/);
  });

  it('does not cry bad beat when the favourite held', () => {
    const line = say(['Ana', 'Beto'], ['As Ah', 'Kd Kc'], '2s 7d 3c 9h Js');
    expect(line).toBe('Ana was never behind and got there. No miracle, no excuses.');
  });

  it('does not depend on seat order when the winner started level', () => {
    const cards = ['As Kd', 'Ah Kc'];
    const b = '2s 7s 9s 3s Jd';
    expect(say(['Ana', 'Beto'], cards, b)).toMatch(/^Ana was never behind/);
    expect(say(['Beto', 'Ana'], [...cards].reverse(), b)).toMatch(/^Ana was never behind/);
  });

  it('credits a mild comeback without calling it a bad beat', () => {
    // 88 v AK, ace on the flop: Ana was only a slight underdog.
    const line = say(['Ana', 'Beto'], ['As Kd', '8h 8c'], 'Ad 5s 3c 9h Js');
    expect(line).toBe('Ana came from behind and took it. Lucky bastard.');
  });

  it('is not a bad beat when the loser peaked at 70%', () => {
    // Overpair against an open-ended straight and overcard draw.
    const line = say(['Ana', 'Beto'], ['Ts Td', 'Jh 9h'], '8c 7d 2s 3c 6h');
    expect(line).not.toMatch(/bad beat/i);
  });

  it('talks about the pot, not winning, when most of the share is a split', () => {
    const line = say(['Ana', 'Beto'], ['Ah Kh', 'Ad Kc'], 'Qh 7h 2s 3c');
    expect(line).toMatch(/^Ana is good for 60% of the pot/);
  });

  it('names joint leaders together', () => {
    const line = say(['Ana', 'Beto', 'Caro'], ['As Kd', 'Ac Kh', 'Qh Jh'], 'Ah 7h 2s 3c');
    expect(line).toMatch(/^Ana and Beto are neck and neck/);
  });

  it('only says "same hand" when everyone is likely to split', () => {
    expect(say(['Ana', 'Beto'], ['As Kd', 'Ah Kc'], '')).toMatch(/^Same damn hand/);
    const three = say(['Ana', 'Beto', 'Caro'], ['As Kd', 'Ah Kc', '8h 8c'], '');
    expect(three).not.toMatch(/^Same damn hand/);
  });

  it('scales the pity to the gap, and never rounds a live hand to certain', () => {
    expect(say(['Ana', 'Beto'], ['As Ah', 'Kd Kc'], '')).toMatch(/deep shit/);
    expect(say(['Ana', 'Beto'], ['As Ah', 'Kd Kc'], '2s 7d 3c 9h')).toMatch(/fucking miracle/);
    expect(say(['Ana', 'Beto'], ['As Ks', 'Qd Jc'], '')).toMatch(/isn’t over/);
    // Only running kings save Beto: 0.1%.
    expect(say(['Ana', 'Beto'], ['As Ah', 'Kd Kc'], 'Ac 7h 2s')).toMatch(/99%/);
  });

  it('calls a split pot, naming only those who split', () => {
    expect(say(['Ana', 'Beto'], ['As Kd', 'Ah Kc'], '2s 7d 3c 9h Js')).toMatch(/split pot/i);
    const three = say(['Ana', 'Beto', 'Caro'], ['As Kd', 'Ah Kc', 'Qs Qd'], 'Ac 7d 3c 9h Js');
    expect(three).toMatch(/Ana and Beto/);
    expect(three).not.toMatch(/Caro/);
  });
});

describe('savedVerdict', () => {
  // Aces against kings: 81% before the flop, a king on the flop.
  const streets = allStreets([parseCards('As Ah'), parseCards('Kd Kc')] as [Card, Card][], parseCards('Ks 7d 3c 9h 2s'));
  const names = ['Ana', 'Beto'];

  it('is a bad beat only if the money was in before it went wrong', () => {
    expect(savedVerdict(streets, 'preflop', names)).toMatch(/^Bad beat! Ana was 81% before the flop/);
    expect(savedVerdict(streets, 'turn', names)).toBe(
      'Beto was never behind once the money was in. No miracle, no excuses.'
    );
  });

  it('tells no comeback story when every card was out', () => {
    expect(savedVerdict(streets, 'river', names)).toMatch(/every card out, and Beto had it/);
  });

  it('looks at the whole hand when nobody was all in', () => {
    expect(savedVerdict(streets, null, names)).toBe(verdict(streets, names));
  });

  it('still calls a split on the river a split', () => {
    const split = allStreets([parseCards('As Kd'), parseCards('Ah Kc')] as [Card, Card][], parseCards('2s 7d 3c 9h Js'));
    expect(savedVerdict(split, 'river', names)).toMatch(/^Split pot/);
  });
});

describe('formatShare', () => {
  it('keeps 0% and 100% for certainty', () => {
    expect(formatShare(0)).toBe('0%');
    expect(formatShare(1)).toBe('100%');
    expect(formatShare(0.0004)).toBe('<0.1%');
    expect(formatShare(0.99971)).toBe('>99.9%');
    expect(formatShare(0.8195)).toBe('82.0%');
  });
});
