import { describe, expect, it } from 'vitest';
import {
  calculateSpreadScale,
  getSpreadPair,
  spreadSoloSpacerWidthPx,
} from '../src/lib/mushafLayout';

/**
 * F5 (1.4.16) — solo page 1 in spread view sits in the RIGHT half of
 * the spread (viewport x = offsetX + scaledWidth), not centered.
 * The spread row used flex justify-center only, so a lone page 1
 * rendered centered instead of placed per spread geometry. The fix
 * inserts a one-page-wide spacer before it; these tests pin the
 * geometry (offsets from calculateSpreadScale) that the spacer uses.
 * Physical-mushaf pairing is NOT claimed verified (Ali's on-device
 * check is still pending).
 */
describe('F5 - solo spread page placement', () => {
  const viewport = { width: 1400, height: 800 };

  it('page 1 is a solo right page', () => {
    expect(getSpreadPair(1)).toEqual({ right: 1, left: null });
  });

  it('page 604 is also solo (last page, right side)', () => {
    expect(getSpreadPair(604)).toEqual({ right: 604, left: null });
  });

  it('(1.4.17, item e) any page above 604 clamps to solo 604 — verified correct, no code change', () => {
    // Research + review confirmed the clamp; this pins it so a
    // future refactor cannot silently turn >604 into a broken pair.
    expect(getSpreadPair(605)).toEqual({ right: 604, left: null });
    expect(getSpreadPair(999)).toEqual({ right: 604, left: null });
    const spread = calculateSpreadScale(viewport);
    expect(spreadSoloSpacerWidthPx(spread, getSpreadPair(700))).toBe(
      spread.scaledWidth
    );
  });

  it('paired pages need no spacer', () => {
    const spread = calculateSpreadScale(viewport);
    expect(spreadSoloSpacerWidthPx(spread, getSpreadPair(2))).toBe(0);
    expect(spreadSoloSpacerWidthPx(spread, getSpreadPair(3))).toBe(0);
    expect(spreadSoloSpacerWidthPx(spread, getSpreadPair(100))).toBe(0);
  });

  it('solo page 1 needs exactly one page-width of spacer', () => {
    const spread = calculateSpreadScale(viewport);
    expect(spreadSoloSpacerWidthPx(spread, getSpreadPair(1))).toBe(spread.scaledWidth);
    expect(spreadSoloSpacerWidthPx(spread, getSpreadPair(604))).toBe(spread.scaledWidth);
  });

  it('with the spacer the solo page starts at offsetX + scaledWidth (right half)', () => {
    const spread = calculateSpreadScale(viewport);
    const spacer = spreadSoloSpacerWidthPx(spread, getSpreadPair(1));
    const soloLeftEdge = spread.offsetX + spacer;
    // In a symmetric spread the right half starts at the viewport middle.
    expect(soloLeftEdge).toBeCloseTo(viewport.width / 2, 6);
    expect(soloLeftEdge).toBeCloseTo(spread.offsetX + spread.scaledWidth, 6);
    // And the page still ends exactly at the spread's right edge.
    expect(soloLeftEdge + spread.scaledWidth).toBeCloseTo(
      spread.offsetX + 2 * spread.scaledWidth,
      6
    );
  });

  it('the offsets themselves come from calculateSpreadScale (not guessed)', () => {
    const spread = calculateSpreadScale(viewport);
    // Contain (min): height binds here — 800 / 729.448.
    expect(spread.scale).toBeCloseTo(800 / 729.448, 6);
    expect(spread.offsetY).toBeCloseTo(0, 6);
    expect(spread.offsetX).toBeGreaterThan(0);
  });
});
