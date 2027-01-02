import { ApiError } from './api';
import type { AddressInput } from './api';

/** Google Maps. The key comes from android/maps.properties when the app is built, see MainActivity. */
let key = '';
export const setMapsKey = (value?: string) => {
  key = value ?? '';
};
/** Without a key the app works as before: the address is typed. */
export const hasMaps = () => key !== '';

export type Point = { latitude: number; longitude: number };
export type FoundPlace = Pick<AddressInput, 'line' | 'city' | 'pin'> & { lat: number; lng: number };
export type Suggestion = { id: string; title: string; text: string };

const TIMEOUT = 15_000;

async function ask(url: string, init: RequestInit = {}): Promise<any> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT);
  let response: Response;
  let data: any;
  try {
    response = await fetch(url, { ...init, signal: stop.signal });
    data = await response.json();
  } catch {
    throw new ApiError(0, 'Could not reach the map. Check your internet and try again.');
  } finally {
    clearTimeout(timer);
  }
  if (response.status !== 200 || (data.status && !['OK', 'ZERO_RESULTS'].includes(data.status))) {
    throw new ApiError(response.status, 'The map is not answering now. You can type the address.');
  }
  return data;
}

type Part = { long_name: string; types: string[] };

/**
 * Street, area, city and PIN code of a point. The house number is left out on purpose:
 * Google gives the nearest one it knows, which is often the neighbour's.
 */
export async function placeAt({ latitude, longitude }: Point): Promise<FoundPlace> {
  const { results = [] } = await ask(
    `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&language=en&key=${key}`,
  );
  const parts: Part[][] = results.map((r: any) => r.address_components);
  const first = (type: string) => {
    for (const list of parts) {
      const hit = list.find(p => p.types.includes(type));
      if (hit) {
        return hit.long_name;
      }
    }
    return '';
  };
  const nearest = parts[0] ?? [];
  const city = first('locality') || first('administrative_area_level_3') || first('administrative_area_level_2');
  const names = ['route', 'neighborhood', 'sublocality_level_2', 'sublocality_level_1']
    .map(type => nearest.find(p => p.types.includes(type))?.long_name ?? '')
    .filter((name, i, all) => name && name !== 'Unnamed Road' && name !== city && all.indexOf(name) === i);
  return {
    line: names.join(', ') || first('sublocality_level_1') || city,
    city,
    pin: first('postal_code').replace(/\D/g, ''),
    lat: latitude,
    lng: longitude,
  };
}

/** `session` ties the typing and the choice together, so that Google counts them as one search. */
export async function searchPlaces(input: string, near: Point, session: string): Promise<Suggestion[]> {
  const { suggestions = [] } = await ask('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
    body: JSON.stringify({
      input,
      sessionToken: session,
      languageCode: 'en',
      includedRegionCodes: ['in'],
      locationBias: { circle: { center: near, radius: 50_000 } },
    }),
  });
  return suggestions
    .filter((x: any) => x.placePrediction)
    .map(({ placePrediction: p }: any) => ({
      id: p.placeId,
      title: p.structuredFormat.mainText.text,
      text: p.structuredFormat.secondaryText?.text ?? '',
    }));
}

export async function pointOf(placeId: string, session: string): Promise<Point> {
  const { location } = await ask(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?sessionToken=${session}`,
    { headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'location' } },
  );
  if (!location) {
    throw new ApiError(404, 'This place was not found. Choose another one.');
  }
  return location;
}

export const newSession = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
