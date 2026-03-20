const OPEN_NOTIFY_URL = 'http://api.open-notify.org/astros.json';

const EMPTY_DATA = { count: 0, crew: [], updated: null };

/**
 * Create a crew data fetcher service.
 * Fetches current ISS crew from Open Notify API.
 *
 * @param {Object} options
 * @param {Function} options.fetchFn - fetch-compatible function
 */
export function createCrewFetcher({ fetchFn }) {
  let cache = null;

  function getData() {
    if (!cache) return EMPTY_DATA;
    return cache;
  }

  async function fetch() {
    try {
      const response = await fetchFn(OPEN_NOTIFY_URL);

      if (!response.ok) {
        throw new Error(`Open Notify returned HTTP ${response.status}`);
      }

      const json = await response.json();

      const issCrew = (json.people || [])
        .filter((p) => p.craft === 'ISS')
        .map((p) => ({
          name: p.name,
          agency: 'ISS',
          role: 'Crew Member',
        }));

      cache = {
        count: issCrew.length,
        crew: issCrew,
        updated: new Date().toISOString(),
      };

      return cache;
    } catch {
      // Return cached data on failure, or empty default
      return cache || EMPTY_DATA;
    }
  }

  return { fetch, getData };
}
