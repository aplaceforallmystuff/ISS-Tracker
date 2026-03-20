import { writable } from 'svelte/store';

export const pipVisible = writable(true);
export const pipExpanded = writable(false);

const STREAMS = [
  { name: 'NASA Official', url: 'https://www.youtube.com/embed/iYmvCUonukw?autoplay=1&mute=1&controls=1&modestbranding=1' },
  { name: 'HD Earth View', url: 'https://www.youtube.com/embed/Hj1XwNjvkDE?autoplay=1&mute=1&controls=1&modestbranding=1' },
];

export const streams = STREAMS;
export const activeStreamIndex = writable(0);
