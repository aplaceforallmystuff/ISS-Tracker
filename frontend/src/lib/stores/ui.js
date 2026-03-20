import { writable } from 'svelte/store';

export const activePanel = writable(null);
// null | 'crew' | 'passes' | 'search'

export const theme = writable(
  typeof localStorage !== 'undefined' ? (localStorage.getItem('theme') || 'dark') : 'dark'
);

export const followISS = writable(false);
export const showShareModal = writable(false);
