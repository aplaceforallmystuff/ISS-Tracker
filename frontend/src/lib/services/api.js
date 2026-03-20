const API_BASE = import.meta.env.VITE_API_URL || 'https://iss.jimchristian.net/api';

async function get(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return res.json();
}

export const api = {
  getPosition: () => get('/position'),
  getTle: () => get('/tle'),
  getCrew: () => get('/crew'),
  getPasses: (lat, lng, days = 5) => get(`/passes?lat=${lat}&lng=${lng}&days=${days}`),
};
