import { describe, it, expect } from 'vitest';
import { computePosition } from '../services/position.js';

// Real TLE data for testing (structurally valid)
const TEST_TLE = {
  line1: '1 25544U 98067A   24001.50000000  .00016717  00000-0  10270-3 0  9005',
  line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
};

describe('Position Computation', () => {
  it('returns lat, lng, alt, velocity from TLE', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);
    expect(pos.latitude).toBeGreaterThanOrEqual(-90);
    expect(pos.latitude).toBeLessThanOrEqual(90);
    expect(pos.longitude).toBeGreaterThanOrEqual(-180);
    expect(pos.longitude).toBeLessThanOrEqual(180);
    expect(pos.altitude).toBeGreaterThan(300);
    expect(pos.altitude).toBeLessThan(500);
    expect(pos.velocity).toBeGreaterThan(25000);
    expect(pos.velocity).toBeLessThan(30000);
  });

  it('returns visibility field', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);
    expect(['daylight', 'eclipsed', 'penumbra']).toContain(pos.visibility);
  });

  it('returns footprint in km', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);
    expect(pos.footprint).toBeGreaterThan(2000);
    expect(pos.footprint).toBeLessThan(6000);
  });

  it('returns timestamp as unix seconds', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);
    expect(pos.timestamp).toBeGreaterThan(1700000000);
  });
});
