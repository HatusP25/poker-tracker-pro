import type { Dots } from './formations';

const SIZE = 220;
const FONT = `900 ${SIZE}px "Anybody Variable", "Archivo", Impact, sans-serif`;
const SQRT3_2 = Math.sqrt(3) / 2;

/**
 * Turn a word into chip centres: draw it, lay a hexagonal grid over it, keep the
 * points that land on ink. The grid is as fine as the chip budget allows.
 */
export function sampleText(text: string, max: number, width: number, height: number): Dots {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = FONT;
  const metrics = ctx.measureText(text);
  canvas.width = Math.ceil(metrics.width + SIZE * 0.4);
  canvas.height = Math.ceil(SIZE * 1.6);
  ctx.font = FONT;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, SIZE * 0.2, SIZE * 1.15);
  // In chips a dollar sign's bar is thinner than one chip and vanishes, which
  // turns $5 into S5. Draw it a bar that survives.
  [...text].forEach((char, i) => {
    if (char !== '$') return;
    const before = ctx.measureText(text.slice(0, i)).width;
    const x = SIZE * 0.2 + before + ctx.measureText(char).width / 2;
    ctx.fillRect(x - SIZE * 0.06, SIZE * 0.35, SIZE * 0.12, SIZE * 0.89);
  });

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const ink = (x: number, y: number) =>
    data[(Math.round(y) * canvas.width + Math.round(x)) * 4 + 3] > 140;

  let x0 = canvas.width;
  let x1 = 0;
  let y0 = canvas.height;
  let y1 = 0;
  for (let y = 0; y < canvas.height; y += 2) {
    for (let x = 0; x < canvas.width; x += 2) {
      if (!ink(x, y)) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 <= x0) return { points: [], radius: 0.2 };

  const grid = (step: number) => {
    const out: { x: number; y: number }[] = [];
    let row = 0;
    for (let y = y0 + step / 2; y <= y1; y += step * SQRT3_2, row++) {
      for (let x = x0 + (row % 2 ? step : step / 2); x <= x1; x += step) {
        if (ink(x, y)) out.push({ x, y });
      }
    }
    return out;
  };

  let lo = 4;
  let hi = 80;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (grid(mid).length > max) lo = mid;
    else hi = mid;
  }

  const k = Math.min(width / (x1 - x0), height / (y1 - y0));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return {
    points: grid(hi).slice(0, max).map(({ x, y }) => ({ x: (x - cx) * k, y: (cy - y) * k })),
    radius: hi * k * 0.49,
  };
}
