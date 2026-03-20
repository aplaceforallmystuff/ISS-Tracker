const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

/**
 * Forward geocode a location query using Nominatim.
 * @param {string} query - Location search string (e.g. "Valencia, Spain")
 * @returns {Promise<{lat: number, lng: number, name: string}>}
 */
export async function geocodeLocation(query) {
  const res = await fetch(
    `${NOMINATIM_URL}?format=json&q=${encodeURIComponent(query)}&limit=1`,
    { headers: { 'User-Agent': 'ISS-Live-Tracker/2.0' } }
  );
  if (!res.ok) throw new Error('Geocoding failed');
  const data = await res.json();
  if (data.length === 0) throw new Error('Location not found');
  return {
    lat: parseFloat(data[0].lat),
    lng: parseFloat(data[0].lon),
    name: data[0].display_name.split(',').slice(0, 2).join(',').trim(),
  };
}
