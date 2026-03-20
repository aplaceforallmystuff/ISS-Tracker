import { writable } from 'svelte/store';

export const userLocation = writable(null);
// null or { lat, lng, name }

export const passes = writable([]);
export const passesLoading = writable(false);
export const passesError = writable(null);
