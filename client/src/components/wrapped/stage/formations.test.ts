import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildLayout, fitStacks, placeStacks, qrModules, toColor, type Pose } from './formations';
import type { Formation } from '@/lib/wrapped/scenes';

const N = 300;
const options = {
  n: N,
  width: 12,
  sample: () => ({ points: [{ x: -1, y: 0 }, { x: 1, y: 0 }], radius: 0.3 }),
};
const pose = (): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 0 });

const every: Formation[] = [
  { kind: 'scatter' },
  { kind: 'pour' },
  { kind: 'swept' },
  { kind: 'text', text: 'HI', color: '#fff' },
  { kind: 'text', text: 'HI', color: '#fff', rain: true },
  { kind: 'stacks', stacks: [{ chips: 9, color: '#f00', unit: 3 }, { chips: 0, color: '#0f0' }] },
  { kind: 'stacks', stacks: [] },
  { kind: 'ring', color: '#fc0' },
  { kind: 'fountain', color: 'hsl(199 90% 60%)' },
  { kind: 'rows', rows: [['#fff', null], ['#000']] },
  { kind: 'rows', rows: [] },
  { kind: 'grid', rows: [{ label: 'Ana', color: '#f00', nights: [true, false, true] }] },
  { kind: 'grid', rows: [] },
  { kind: 'clash', left: '#fc0', right: '#555' },
  { kind: 'qr', url: 'https://example.test/w/cml04c5wl0000768dcul7s2jp' },
];

describe('buildLayout', () => {
  it.each(every.map((f) => [f.kind, f] as const))('%s gives every chip a real place', (_k, f) => {
    const layout = buildLayout(f, options);
    expect(layout.colors).toHaveLength(N);
    for (const t of [0, 1.3, 60]) {
      for (let i = 0; i < N; i++) {
        const out = pose();
        layout.pose(i, t, out);
        expect([...out.p.toArray(), ...out.q.toArray(), out.s].every(Number.isFinite)).toBe(true);
        expect(out.s).toBeGreaterThanOrEqual(0);
        expect(out.q.length()).toBeCloseTo(1, 5);
      }
    }
  });

  it('labels only the stacks that have something to say', () => {
    const { labels } = buildLayout(
      { kind: 'stacks', stacks: [{ chips: 3, color: '#f00', top: '3', bottom: 'Ana' }, { chips: 0, color: '#0f0', bottom: 'Bo' }] },
      options
    );
    expect(labels.map((l) => l.text)).toEqual(['3', 'Ana', 'Bo']);
  });
});

describe('grid', () => {
  it('sets each chip off as the light crosses it, and not before', () => {
    const layout = buildLayout({ kind: 'grid', rows: [{ label: 'Ana', color: '#f00', nights: [true, true, true] }] }, options);
    const z = (i: number, t: number) => {
      const out = pose();
      layout.pose(i, t, out);
      return out.p.z;
    };
    expect([0, 1, 2].map((i) => z(i, 5))).toEqual([0, 0, 0]);
    Object.assign(layout.sweep!, { at: 10, step: 1, loops: 2 });
    expect(z(0, 10)).toBeGreaterThan(0.8);
    expect(z(2, 10)).toBe(0);
    expect(z(2, 12)).toBeGreaterThan(0.8);
    // Second lap.
    expect(z(0, 13)).toBeGreaterThan(0.8);
  });
});

describe('qr', () => {
  it('fits a full-length link in the chips a laptop has', () => {
    const { dark, count } = qrModules(`https://poker-tracker-production.up.railway.app/w/cml04c5wl0000768dcul7s2jp?year=2026`);
    expect(dark.length).toBeLessThan(900);
    expect(count).toBeGreaterThan(20);
  });
});

describe('stack fitting', () => {
  it('never asks for more chips than there are', () => {
    const fitted = fitStacks(Array.from({ length: 12 }, () => ({ chips: 60, color: '#fff' })), 280);
    expect(fitted.reduce((s, f) => s + f.chips, 0)).toBeLessThanOrEqual(280);
  });
  it('keeps the stacks inside the frame and off each other', () => {
    for (const count of [1, 2, 5, 12, 24]) {
      const places = placeStacks(count, 12);
      expect(Math.abs(places[0].x)).toBeLessThanOrEqual(6);
      expect(places[0].radius * 2).toBeLessThan(places[0].spacing);
    }
  });
});

describe('toColor', () => {
  it('reads the app palette, which three.js does not parse as written', () => {
    expect(toColor('hsl(199 90% 60%)').getHexString()).toBe(toColor('hsl(199, 90%, 60%)').getHexString());
    expect(toColor('hsl(199 90% 60%)').getHexString()).not.toBe('ffffff');
  });
});
