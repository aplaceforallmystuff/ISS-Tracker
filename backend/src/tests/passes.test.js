import { describe, it, expect } from 'vitest';
import { computePasses } from '../services/passes.js';

const TEST_TLE = {
  line1: '1 25544U 98067A   24001.50000000  .00016717  00000-0  10270-3 0  9005',
  line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
};

describe('Pass Predictions', () => {
  it('returns array of passes for a location', () => {
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 3);
    expect(Array.isArray(passes)).toBe(true);
    expect(passes.length).toBeGreaterThan(0);
  });

  it('each pass has required fields', () => {
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 3);
    const pass = passes[0];
    expect(pass).toHaveProperty('start');
    expect(pass).toHaveProperty('end');
    expect(pass).toHaveProperty('duration_seconds');
    expect(pass).toHaveProperty('max_elevation');
    expect(pass).toHaveProperty('start_azimuth');
    expect(pass).toHaveProperty('end_azimuth');
    expect(pass).toHaveProperty('start_azimuth_degrees');
    expect(pass).toHaveProperty('end_azimuth_degrees');
    expect(pass).toHaveProperty('quality');
  });

  it('max_elevation is between 0 and 90', () => {
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 3);
    for (const pass of passes) {
      expect(pass.max_elevation).toBeGreaterThanOrEqual(0);
      expect(pass.max_elevation).toBeLessThanOrEqual(90);
    }
  });

  it('quality label matches elevation thresholds', () => {
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 5);
    for (const pass of passes) {
      if (pass.max_elevation > 60) expect(pass.quality).toBe('excellent');
      else if (pass.max_elevation > 45) expect(pass.quality).toBe('great');
      else if (pass.max_elevation > 30) expect(pass.quality).toBe('good');
      else expect(pass.quality).toBe('fair');
    }
  });
});
