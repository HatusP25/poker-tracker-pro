import { describe, it, expect } from 'vitest';
import { wrappedYear } from './season';

describe('wrappedYear', () => {
  it('opens on December 1 and closes after January', () => {
    expect(wrappedYear(new Date(2026, 10, 30))).toBeNull();
    expect(wrappedYear(new Date(2026, 11, 1))).toBe(2026);
    expect(wrappedYear(new Date(2027, 0, 31))).toBe(2026);
    expect(wrappedYear(new Date(2027, 1, 1))).toBeNull();
  });
});
