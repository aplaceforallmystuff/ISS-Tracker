import * as satellite from 'satellite.js';

const EARTH_RADIUS_KM = 6371;

/**
 * Compute ISS position from TLE data using SGP4 propagation.
 *
 * @param {string} line1 - TLE line 1
 * @param {string} line2 - TLE line 2
 * @param {Date} [date=new Date()] - Date for propagation (default: now)
 * @returns {{ latitude: number, longitude: number, altitude: number, velocity: number, visibility: string, timestamp: number, footprint: number }}
 */
export function computePosition(line1, line2, date = new Date()) {
  const satrec = satellite.twoline2satrec(line1, line2);
  const positionAndVelocity = satellite.propagate(satrec, date);

  const positionEci = positionAndVelocity.position;
  const velocityEci = positionAndVelocity.velocity;

  if (!positionEci || typeof positionEci === 'boolean') {
    throw new Error('SGP4 propagation failed — TLE may be stale or invalid');
  }

  const gmst = satellite.gstime(date);
  const geodetic = satellite.eciToGeodetic(positionEci, gmst);

  const latitude = satellite.degreesLat(geodetic.latitude);
  const longitude = satellite.degreesLong(geodetic.longitude);
  const altitude = geodetic.height; // km

  // Velocity magnitude in km/s, convert to km/h
  const vx = velocityEci.x;
  const vy = velocityEci.y;
  const vz = velocityEci.z;
  const velocityKmS = Math.sqrt(vx * vx + vy * vy + vz * vz);
  const velocity = velocityKmS * 3600; // km/h

  // Footprint: ground visibility radius from altitude
  const footprint = EARTH_RADIUS_KM * Math.acos(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + altitude));

  // Visibility: simplified Earth shadow check
  const visibility = computeVisibility(positionEci, date);

  const timestamp = Math.floor(date.getTime() / 1000);

  return { latitude, longitude, altitude, velocity, visibility, timestamp, footprint };
}

/**
 * Simplified visibility determination based on sun position relative to satellite.
 * Checks whether the satellite is in Earth's shadow cone.
 */
function computeVisibility(positionEci, date) {
  const sunEci = approximateSunEci(date);

  // Vector from Earth center to satellite
  const satR = Math.sqrt(positionEci.x ** 2 + positionEci.y ** 2 + positionEci.z ** 2);

  // Angle between sun and satellite vectors (from Earth center)
  const dotProduct = positionEci.x * sunEci.x + positionEci.y * sunEci.y + positionEci.z * sunEci.z;
  const sunR = Math.sqrt(sunEci.x ** 2 + sunEci.y ** 2 + sunEci.z ** 2);
  const cosAngle = dotProduct / (satR * sunR);

  // If satellite is on the sunlit side, it's in daylight
  if (cosAngle > 0) {
    return 'daylight';
  }

  // Satellite is on the dark side — check if inside Earth's shadow cone
  // Shadow half-angle: sin(theta) = R_earth / R_sat
  const sinShadow = EARTH_RADIUS_KM / satR;
  // Angle from anti-sun direction
  const cosAntiSun = -cosAngle;
  const sinAngle = Math.sqrt(1 - cosAntiSun * cosAntiSun);

  if (sinAngle < sinShadow) {
    return 'eclipsed';
  }

  return 'penumbra';
}

/**
 * Approximate Sun position in ECI coordinates.
 * Uses a simplified solar position model (accurate to ~1 degree).
 */
function approximateSunEci(date) {
  // Julian date
  const jd = (date.getTime() / 86400000) + 2440587.5;
  // Centuries from J2000.0
  const T = (jd - 2451545.0) / 36525.0;

  // Mean longitude (degrees)
  const L0 = (280.46646 + 36000.76983 * T) % 360;
  // Mean anomaly (degrees)
  const M = (357.52911 + 35999.05029 * T) % 360;
  const Mrad = M * Math.PI / 180;

  // Ecliptic longitude (degrees)
  const C = 1.9146 * Math.sin(Mrad) + 0.02 * Math.sin(2 * Mrad);
  const sunLon = (L0 + C) * Math.PI / 180;

  // Obliquity of ecliptic
  const obliquity = (23.439 - 0.00013 * T) * Math.PI / 180;

  // Sun distance ~1 AU in km
  const sunDist = 149597870.7;

  // ECI coordinates
  const x = sunDist * Math.cos(sunLon);
  const y = sunDist * Math.sin(sunLon) * Math.cos(obliquity);
  const z = sunDist * Math.sin(sunLon) * Math.sin(obliquity);

  return { x, y, z };
}
