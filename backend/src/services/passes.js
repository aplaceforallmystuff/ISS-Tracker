import * as satellite from 'satellite.js';

const DEG = 180 / Math.PI;

const COMPASS_POINTS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

function degreesToCompass(deg) {
  const normalized = ((deg % 360) + 360) % 360;
  const index = Math.round(normalized / 22.5) % 16;
  return COMPASS_POINTS[index];
}

function qualityLabel(maxElevation) {
  if (maxElevation > 60) return 'excellent';
  if (maxElevation > 45) return 'great';
  if (maxElevation > 30) return 'good';
  return 'fair';
}

/**
 * Compute visible ISS passes for an observer location.
 *
 * @param {string} line1 - TLE line 1
 * @param {string} line2 - TLE line 2
 * @param {number} observerLat - Observer latitude in degrees
 * @param {number} observerLng - Observer longitude in degrees
 * @param {number} [days=5] - Number of days to search
 * @returns {Array} Array of pass objects
 */
export function computePasses(line1, line2, observerLat, observerLng, days = 5) {
  const satrec = satellite.twoline2satrec(line1, line2);

  const observerGd = {
    longitude: observerLng / DEG, // convert to radians
    latitude: observerLat / DEG,
    height: 0, // km above ellipsoid
  };

  const now = new Date();
  const endTime = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const stepMs = 60 * 1000; // 1-minute steps
  const MIN_ELEVATION = 10; // degrees

  const passes = [];
  let inPass = false;
  let currentPass = null;

  for (let t = now.getTime(); t <= endTime.getTime(); t += stepMs) {
    const date = new Date(t);
    const posVel = satellite.propagate(satrec, date);

    if (!posVel.position || typeof posVel.position === 'boolean') {
      continue;
    }

    const gmst = satellite.gstime(date);
    const ecf = satellite.eciToEcf(posVel.position, gmst);
    const lookAngles = satellite.ecfToLookAngles(observerGd, ecf);

    const elevationDeg = lookAngles.elevation * DEG;
    const azimuthDeg = lookAngles.azimuth * DEG;

    if (elevationDeg >= MIN_ELEVATION) {
      if (!inPass) {
        // Start of a new pass
        inPass = true;
        currentPass = {
          startTime: date,
          endTime: date,
          maxElevation: elevationDeg,
          startAzimuthDeg: azimuthDeg,
          endAzimuthDeg: azimuthDeg,
        };
      } else {
        // Continue existing pass
        if (elevationDeg > currentPass.maxElevation) {
          currentPass.maxElevation = elevationDeg;
        }
        currentPass.endTime = date;
        currentPass.endAzimuthDeg = azimuthDeg;
      }
    } else if (inPass) {
      // Pass ended
      inPass = false;
      passes.push(formatPass(currentPass));
      currentPass = null;
    }
  }

  // Close any pass still in progress at end of window
  if (inPass && currentPass) {
    passes.push(formatPass(currentPass));
  }

  return passes;
}

function formatPass(raw) {
  const durationSeconds = Math.round(
    (raw.endTime.getTime() - raw.startTime.getTime()) / 1000
  );
  const startAzNorm = ((raw.startAzimuthDeg % 360) + 360) % 360;
  const endAzNorm = ((raw.endAzimuthDeg % 360) + 360) % 360;

  return {
    start: raw.startTime.toISOString(),
    end: raw.endTime.toISOString(),
    duration_seconds: durationSeconds,
    max_elevation: Math.round(raw.maxElevation * 10) / 10,
    start_azimuth: degreesToCompass(startAzNorm),
    end_azimuth: degreesToCompass(endAzNorm),
    start_azimuth_degrees: Math.round(startAzNorm),
    end_azimuth_degrees: Math.round(endAzNorm),
    quality: qualityLabel(raw.maxElevation),
  };
}
