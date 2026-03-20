/**
 * Coordinate-based region name lookup.
 *
 * Uses rough bounding boxes for continents and coordinate-range rules
 * for oceans. No external dependencies. The ISS spends ~70% of time
 * over water, so ocean identification is the common path.
 */

// Land regions — checked first. Order matters: smaller/more-specific
// regions should come before larger overlapping ones.
const LAND_REGIONS = [
  { name: 'Europe',        minLat: 36,  maxLat: 71,  minLng: -10, maxLng: 40  },
  { name: 'North America', minLat: 15,  maxLat: 72,  minLng: -168, maxLng: -52 },
  { name: 'South America', minLat: -56, maxLat: 15,  minLng: -82, maxLng: -34 },
  { name: 'Africa',        minLat: -35, maxLat: 37,  minLng: -18, maxLng: 52  },
  { name: 'Asia',          minLat: 10,  maxLat: 72,  minLng: 40,  maxLng: 180 },
  { name: 'Australia',     minLat: -45, maxLat: -10, minLng: 110, maxLng: 155 },
  { name: 'Antarctica',    minLat: -90, maxLat: -80, minLng: -180, maxLng: 180 },
];

/**
 * Return a human-readable region name for a lat/lng coordinate.
 *
 * @param {number} lat  Latitude  (-90 to 90)
 * @param {number} lng  Longitude (-180 to 180)
 * @returns {string} Region name (continent or ocean)
 */
export function getRegionName(lat, lng) {
  // Check land regions first
  for (const r of LAND_REGIONS) {
    if (lat >= r.minLat && lat <= r.maxLat && lng >= r.minLng && lng <= r.maxLng) {
      return r.name;
    }
  }

  // Ocean rules
  if (lat > 66)  return 'Arctic Ocean';
  if (lat < -60) return 'Southern Ocean';

  // Atlantic: roughly lng -80 to 0 (excluding land already matched above)
  if (lng >= -80 && lng <= 0) return 'Atlantic Ocean';

  // Indian: roughly lng 20-140, southern hemisphere
  if (lng >= 20 && lng <= 140 && lat < 0) return 'Indian Ocean';

  // Default — Pacific is the largest ocean and covers most remaining area
  return 'Pacific Ocean';
}
