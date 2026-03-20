/**
 * Formatting utilities for ISS telemetry display.
 */

/**
 * Format latitude with N/S suffix.
 * @param {number} lat - Latitude in degrees (-90 to 90)
 * @returns {string} e.g. "51.6420°N"
 */
export function formatLat(lat) {
  if (lat == null) return '--';
  const suffix = lat >= 0 ? 'N' : 'S';
  return `${Math.abs(lat).toFixed(4)}\u00B0${suffix}`;
}

/**
 * Format longitude with E/W suffix.
 * @param {number} lng - Longitude in degrees (-180 to 180)
 * @returns {string} e.g. "122.3148°W"
 */
export function formatLng(lng) {
  if (lng == null) return '--';
  const suffix = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lng).toFixed(4)}\u00B0${suffix}`;
}

/**
 * Format altitude with 1 decimal place.
 * @param {number} alt - Altitude in km
 * @returns {string} e.g. "408.2 km"
 */
export function formatAltitude(alt) {
  if (alt == null) return '--';
  return `${alt.toFixed(1)} km`;
}

/**
 * Format velocity with comma thousands separator.
 * @param {number} vel - Velocity in km/h
 * @returns {string} e.g. "27,580 km/h"
 */
export function formatVelocity(vel) {
  if (vel == null) return '--';
  return `${Math.round(vel).toLocaleString('en-US')} km/h`;
}
