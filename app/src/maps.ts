import type { FoundPlace } from './api';

/**
 * Google's map is drawn by the phone. Addresses and searches go through our server, see
 * `api.placeAt` and the ones after it, so that the key with a bill is not in the app.
 */
let ready = false;
/** Whether a map can be drawn: false when the app was built without android/maps.properties. */
export const setMaps = (value?: boolean) => {
  ready = value === true;
};
/** Without the map the app works as before: the address is typed. */
export const hasMaps = () => ready;

export type Point = { latitude: number; longitude: number };
export type { FoundPlace };

/** Ties the typing and the choice together, so that Google counts them as one search. */
export const newSession = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
