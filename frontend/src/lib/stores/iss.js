import { writable } from 'svelte/store';

export const issPosition = writable(null);
// Values: null (initial) or { latitude, longitude, altitude, velocity, visibility, timestamp, footprint, region }

export const connectionStatus = writable('connecting');
// Values: 'connecting' | 'ws' | 'reconnecting' | 'rest' | 'offline'

export const orbitTrail = writable([]);
// Array of [lat, lng] pairs, max 300 entries (10 minutes at 2s intervals)
