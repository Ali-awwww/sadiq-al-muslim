import { describe, expect, it } from 'vitest';
import {
  MUSHAF_PAGE_HEIGHT,
  MUSHAF_PAGE_WIDTH,
  calculateMushafScale,
  calculateSpreadScale,
  clampPageZoom,
  computePinchZoom,
  getSpreadPair,
} from '../src/lib/mushafLayout';
import { computeTextFontSizePx } from '../src/components/TextReader';

describe('N2 - page zoom and font size are clamped', () => {
  it('clampPageZoom keeps 60..130 and falls back to 100', () => {
    expect(clampPageZoom(100)).toBe(100);
    expect(clampPageZoom(60)).toBe(60);
    expect(clampPageZoom(130)).toBe(130);
    // A stored 200% zoom used to render a 52px text font.
    expect(clampPageZoom(200)).toBe(130);
    expect(clampPageZoom(10)).toBe(60);
    expect(clampPageZoom(NaN)).toBe(100);
    expect(clampPageZoom('200')).toBe(130);
    expect(clampPageZoom(undefined)).toBe(100);
    expect(clampPageZoom(null)).toBe(100);
  });

  it('computeTextFontSizePx clamps its output to 12..64px', () => {
    expect(computeTextFontSizePx(26, 100)).toBe(26);
    expect(computeTextFontSizePx(38, 130)).toBe(49);
    // 38px base x 200% zoom would be 76px unclamped.
    expect(computeTextFontSizePx(38, 200)).toBe(64);
    expect(computeTextFontSizePx(18, 10)).toBe(12);
    expect(computeTextFontSizePx(NaN, NaN)).toBe(34); // الافتراضي الجديد 34 بأمر علي
  });
});

describe('184 - pinch-to-zoom', () => {
  it('scales zoom with finger distance', () => {
    expect(computePinchZoom(100, 150, 100)).toBe(130); // 150% clamped
    expect(computePinchZoom(100, 120, 100)).toBe(120);
    expect(computePinchZoom(200, 100, 100)).toBe(60); // 50% clamped
    expect(computePinchZoom(100, 80, 100)).toBe(80);
  });

  it('returns the start zoom for degenerate distances', () => {
    expect(computePinchZoom(0, 100, 100)).toBe(100);
    expect(computePinchZoom(100, 0, 90)).toBe(90);
    expect(computePinchZoom(NaN, 100, 100)).toBe(100);
  });
});

describe('183 - two-page spread (additive branch)', () => {
  it('calculateMushafScale is unchanged (cover, Math.max) — regression guard', () => {
    // Portrait phone: scale = max(w/510.236, h/729.448).
    const r = calculateMushafScale(
      { width: 390, height: 844 },
      { width: MUSHAF_PAGE_WIDTH, height: MUSHAF_PAGE_HEIGHT }
    );
    expect(r.scale).toBeCloseTo(844 / MUSHAF_PAGE_HEIGHT, 6);
    expect(r.scaledWidth).toBeCloseTo(MUSHAF_PAGE_WIDTH * r.scale, 3);
    expect(r.scaledHeight).toBeCloseTo(844, 3);
    // Landscape: width drives the cover scale.
    const land = calculateMushafScale(
      { width: 844, height: 390 },
      { width: MUSHAF_PAGE_WIDTH, height: MUSHAF_PAGE_HEIGHT }
    );
    expect(land.scale).toBeCloseTo(844 / MUSHAF_PAGE_WIDTH, 6);
  });

  it('calculateSpreadScale fits two pages (contain, Math.min)', () => {
    const r = calculateSpreadScale({ width: 1200, height: 800 });
    // Two pages side by side must fit the width: 2 * scaledWidth <= 1200.
    expect(2 * r.scaledWidth).toBeLessThanOrEqual(1200 + 0.001);
    expect(r.scaledHeight).toBeLessThanOrEqual(800 + 0.001);
    // The spread scale is smaller than the single-page cover scale.
    const single = calculateMushafScale({ width: 1200, height: 800 });
    expect(r.scale).toBeLessThan(single.scale);
  });

  it('getSpreadPair: page 1 is solo, then RTL pairs (2,3), (4,5)...', () => {
    expect(getSpreadPair(1)).toEqual({ right: 1, left: null });
    expect(getSpreadPair(2)).toEqual({ right: 2, left: 3 });
    expect(getSpreadPair(3)).toEqual({ right: 2, left: 3 });
    expect(getSpreadPair(4)).toEqual({ right: 4, left: 5 });
    expect(getSpreadPair(604)).toEqual({ right: 604, left: null });
    expect(getSpreadPair(603)).toEqual({ right: 602, left: 603 });
    // The right page is always the earlier one (RTL pairing).
    for (const p of [2, 3, 10, 11, 100, 101]) {
      const pair = getSpreadPair(p);
      expect(pair.right).not.toBeNull();
      if (pair.left !== null) expect(pair.right!).toBeLessThan(pair.left);
    }
  });

  it('getSpreadPair rejects invalid pages', () => {
    expect(getSpreadPair(0)).toEqual({ right: null, left: null });
    expect(getSpreadPair(-5)).toEqual({ right: null, left: null });
    expect(getSpreadPair(605)).toEqual({ right: 604, left: null });
  });
});
