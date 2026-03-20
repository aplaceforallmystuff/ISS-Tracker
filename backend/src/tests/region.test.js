import { describe, it, expect } from 'vitest';
import { getRegionName } from '../services/region.js';

describe('Region Lookup', () => {
  it('returns ocean name for mid-Pacific coordinates', () => {
    expect(getRegionName(0, -160)).toBe('Pacific Ocean');
  });

  it('returns ocean name for mid-Atlantic coordinates', () => {
    expect(getRegionName(30, -40)).toBe('Atlantic Ocean');
  });

  it('returns ocean name for Southern Ocean coordinates', () => {
    expect(getRegionName(-65, 30)).toBe('Southern Ocean');
  });

  it('returns a continent name for continental coordinates', () => {
    const result = getRegionName(48, 11); // Central Europe
    expect(result).not.toBe('Unknown');
  });

  it('returns Arctic Ocean for high latitude', () => {
    expect(getRegionName(75, 50)).toBe('Arctic Ocean');
  });

  it('returns Antarctica for far south land', () => {
    expect(getRegionName(-85, 0)).toBe('Antarctica');
  });

  it('returns Indian Ocean for coordinates south of Asia', () => {
    expect(getRegionName(-20, 80)).toBe('Indian Ocean');
  });

  it('returns Africa for central Africa coordinates', () => {
    expect(getRegionName(5, 25)).toBe('Africa');
  });

  it('returns North America for US coordinates', () => {
    expect(getRegionName(40, -100)).toBe('North America');
  });

  it('returns South America for Brazil coordinates', () => {
    expect(getRegionName(-15, -50)).toBe('South America');
  });

  it('returns Asia for central Asia coordinates', () => {
    expect(getRegionName(45, 90)).toBe('Asia');
  });

  it('returns Australia for Australian coordinates', () => {
    expect(getRegionName(-25, 135)).toBe('Australia');
  });
});
