import { writable } from 'svelte/store';

export const crewData = writable({ count: 0, crew: [], updated: null });
export const crewLoading = writable(false);
export const crewError = writable(null);
