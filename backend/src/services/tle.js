import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const CELESTRAK_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=3LE';

/**
 * Parse epoch from TLE line1 columns 18-32.
 * Format: 2-digit year + fractional day of year.
 * Year > 56 => 1900s, year <= 56 => 2000s.
 */
function parseEpoch(line1) {
  const epochStr = line1.substring(18, 32).trim();
  const yearPart = parseInt(epochStr.substring(0, 2), 10);
  const dayFraction = parseFloat(epochStr.substring(2));

  const year = yearPart > 56 ? 1900 + yearPart : 2000 + yearPart;

  // Convert fractional day of year to a Date
  // Day 1 = Jan 1, so we start from Dec 31 of previous year
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const epochMs = jan1.getTime() + (dayFraction - 1) * 86400000;

  return new Date(epochMs).toISOString();
}

/**
 * Parse 3LE text to extract line1 and line2 for ISS (NORAD 25544).
 */
function parseTLE(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  let line1 = null;
  let line2 = null;

  for (const line of lines) {
    if (line.startsWith('1 25544')) line1 = line;
    if (line.startsWith('2 25544')) line2 = line;
  }

  if (!line1 || !line2) {
    throw new Error('Could not find ISS TLE lines (1 25544 / 2 25544) in response');
  }

  return { line1, line2 };
}

/**
 * Create a TLE fetcher service with dependency injection.
 * @param {Object} options
 * @param {Function} options.fetchFn - fetch-compatible function
 * @param {string} options.dataDir - directory for disk cache
 */
export function createTleFetcher({ fetchFn, dataDir }) {
  let cache = null;

  const diskPath = join(dataDir, 'tle.json');

  function _setCache(data) {
    cache = data;
  }

  function getData() {
    if (!cache) return null;

    const ageMs = Date.now() - cache.fetchedAt;
    const age_hours = ageMs / (1000 * 60 * 60);

    return {
      line1: cache.line1,
      line2: cache.line2,
      epoch: cache.epoch,
      age_hours,
    };
  }

  async function saveToDisk(data) {
    try {
      await mkdir(dataDir, { recursive: true });
      await writeFile(diskPath, JSON.stringify(data, null, 2));
    } catch {
      // Non-fatal: disk save is best-effort
    }
  }

  async function loadFromDisk() {
    try {
      const raw = await readFile(diskPath, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async function fetch() {
    try {
      const response = await fetchFn(CELESTRAK_URL);

      if (!response.ok) {
        throw new Error(`CelesTrak returned HTTP ${response.status}`);
      }

      const text = await response.text();
      const { line1, line2 } = parseTLE(text);
      const epoch = parseEpoch(line1);

      const data = { line1, line2, epoch, fetchedAt: Date.now() };
      cache = data;
      await saveToDisk(data);

      return data;
    } catch (err) {
      // Try memory cache first
      if (cache) return cache;

      // Try disk cache
      const diskData = await loadFromDisk();
      if (diskData) {
        cache = diskData;
        return diskData;
      }

      throw err;
    }
  }

  return { fetch, getData, _setCache };
}
