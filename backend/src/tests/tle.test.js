import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createTleFetcher } from '../services/tle.js';

describe('TLE Fetcher', () => {
  const SAMPLE_TLE = `ISS (ZARYA)
1 25544U 98067A   26079.50000000  .00016717  00000-0  10270-3 0  9005
2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450`;

  it('parses TLE lines from CelesTrak response', async () => {
    const fetcher = createTleFetcher({
      fetchFn: vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(SAMPLE_TLE) }),
      dataDir: '/tmp/test-tle-parse',
    });

    const tle = await fetcher.fetch();

    expect(tle.line1).toMatch(/^1 25544U/);
    expect(tle.line2).toMatch(/^2 25544/);
    expect(tle.epoch).toBeDefined();
  });

  it('extracts epoch date from TLE line1', async () => {
    const fetcher = createTleFetcher({
      fetchFn: vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(SAMPLE_TLE) }),
      dataDir: '/tmp/test-tle-epoch',
    });

    const tle = await fetcher.fetch();

    // 26079.50000000 => year 2026, day 79.5 => March 20, 2026 at noon UTC
    const epoch = new Date(tle.epoch);
    expect(epoch.getUTCFullYear()).toBe(2026);
    expect(epoch.getUTCMonth()).toBe(2); // March = 2
    expect(epoch.getUTCDate()).toBe(20);
    expect(epoch.getUTCHours()).toBe(12);
  });

  it('returns cached TLE when fetch fails', async () => {
    const fetcher = createTleFetcher({
      fetchFn: vi.fn().mockRejectedValue(new Error('Network error')),
      dataDir: '/tmp/test-tle-cache',
    });

    // Seed cache
    fetcher._setCache({
      line1: '1 25544U 98067A   26079.50000000  .00016717  00000-0  10270-3 0  9005',
      line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
      epoch: '2026-03-20T12:00:00.000Z',
      fetchedAt: Date.now(),
    });

    const tle = await fetcher.fetch();
    expect(tle.line1).toMatch(/^1 25544U/);
  });

  it('returns null from getData when no cache exists', () => {
    const fetcher = createTleFetcher({ fetchFn: vi.fn(), dataDir: '/tmp/test-tle-null' });
    expect(fetcher.getData()).toBeNull();
  });

  it('calculates age_hours correctly', () => {
    const fetcher = createTleFetcher({ fetchFn: vi.fn(), dataDir: '/tmp/test-tle-age' });
    const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
    fetcher._setCache({
      line1: '1 25544U 98067A   26079.50000000  .00016717  00000-0  10270-3 0  9005',
      line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
      epoch: '2026-03-20T12:00:00.000Z',
      fetchedAt: twoHoursAgo,
    });

    const data = fetcher.getData();
    expect(data.age_hours).toBeCloseTo(2, 0);
  });

  it('throws when fetch fails and no cache exists', async () => {
    const fetcher = createTleFetcher({
      fetchFn: vi.fn().mockRejectedValue(new Error('Network error')),
      dataDir: '/tmp/test-tle-nocache',
    });

    await expect(fetcher.fetch()).rejects.toThrow();
  });

  it('handles non-ok HTTP response', async () => {
    const fetcher = createTleFetcher({
      fetchFn: vi.fn().mockResolvedValue({ ok: false, status: 503, text: () => Promise.resolve('') }),
      dataDir: '/tmp/test-tle-503',
    });

    // Seed cache so it falls back
    fetcher._setCache({
      line1: '1 25544U 98067A   26079.50000000  .00016717  00000-0  10270-3 0  9005',
      line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
      epoch: '2026-03-20T12:00:00.000Z',
      fetchedAt: Date.now(),
    });

    const tle = await fetcher.fetch();
    expect(tle.line1).toMatch(/^1 25544U/);
  });
});
