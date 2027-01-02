import { HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { config } from '../config.js';
import type { PlaceDto, PointDto, SearchDto } from './maps.dto.js';

type Part = { long_name: string; types: string[] };

/** Asks Google for the app, so that the key with a bill stays on the server. */
@Injectable()
export class MapsService {
  private readonly log = new Logger('Maps');
  /** Questions of today, by customer and in all. Kept in memory: a restart only forgives some. */
  private day = '';
  private total = 0;
  private readonly byUser = new Map<string, number>();

  /**
   * Street, area, city and PIN code of a point. The house number is left out on purpose:
   * Google gives the nearest one it knows, which is often the neighbour's.
   */
  async address(userId: string, { lat, lng }: PointDto) {
    const data = await this.ask(userId, 'https://maps.googleapis.com', (base, key) => [
      `${base}/maps/api/geocode/json?latlng=${lat},${lng}&language=en&key=${encodeURIComponent(key)}`,
    ]);
    const parts: Part[][] = (data.results ?? []).map((r: { address_components: Part[] }) => r.address_components);
    const named = (list: Part[], type: string) => list.find(p => p.types.includes(type))?.long_name ?? '';
    const first = (type: string) => parts.map(list => named(list, type)).find(Boolean) ?? '';
    const city = first('locality') || first('administrative_area_level_3') || first('administrative_area_level_2');
    const names = ['route', 'neighborhood', 'sublocality_level_2', 'sublocality_level_1']
      .map(type => named(parts[0] ?? [], type))
      .filter((name, i, all) => name && name !== 'Unnamed Road' && name !== city && all.indexOf(name) === i);
    return {
      line: names.join(', ') || first('sublocality_level_1') || city,
      city,
      pin: first('postal_code').replace(/\D/g, ''),
      lat,
      lng,
    };
  }

  async search(userId: string, { input, lat, lng, session }: SearchDto) {
    const data = await this.ask(userId, 'https://places.googleapis.com', (base, key) => [
      `${base}/v1/places:autocomplete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
        body: JSON.stringify({
          input,
          sessionToken: session,
          languageCode: 'en',
          includedRegionCodes: ['in'],
          locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 50_000 } },
        }),
      },
    ]);
    return (data.suggestions ?? []).flatMap(({ placePrediction: p }: any) =>
      p
        ? [{ id: p.placeId, title: p.structuredFormat.mainText.text, text: p.structuredFormat.secondaryText?.text ?? '' }]
        : [],
    );
  }

  async place(userId: string, { id, session }: PlaceDto) {
    const { location } = await this.ask(userId, 'https://places.googleapis.com', (base, key) => [
      `${base}/v1/places/${id}?sessionToken=${session}`,
      { headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'location' } },
    ]);
    if (!location) {
      throw new NotFoundException('This place was not found. Choose another one.');
    }
    return { lat: location.latitude, lng: location.longitude };
  }

  private async ask(
    userId: string, google: string, build: (base: string, key: string) => [url: string, init?: RequestInit],
  ): Promise<any> {
    const maps = config.maps;
    const unavailable = () => new ServiceUnavailableException('The map is not answering now. You can type the address.');
    if (!maps) {
      throw unavailable();
    }
    this.count(userId, maps);
    const [url, init] = build(maps.url ?? google, maps.key);
    let problem: string;
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
      const data: any = await response.json();
      if (response.ok && (!data.status || ['OK', 'ZERO_RESULTS'].includes(data.status))) {
        return data;
      }
      // Google's own words, for example that the key is not allowed to do this.
      problem = `${response.status} ${data.status ?? ''} ${data.error_message ?? data.error?.message ?? ''}`;
    } catch (error) {
      problem = (error as Error).message;
    }
    this.log.warn(`Google did not answer: ${problem.replaceAll(maps.key, '(key)').slice(0, 300)}`);
    throw unavailable();
  }

  /** Google sends a bill, so one person or a broken app must not be able to ask without end. */
  private count(userId: string, { perDay, perUserDay }: { perDay: number; perUserDay: number }) {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.total = 0;
      this.byUser.clear();
    }
    const own = this.byUser.get(userId) ?? 0;
    if (own >= perUserDay || this.total >= perDay) {
      if (own < perUserDay) {
        this.log.warn(`MAPS_PER_DAY is used up: ${perDay}`);
      }
      throw new HttpException('The map was used very often today. Please type the address.', 429);
    }
    this.total++;
    this.byUser.set(userId, own + 1);
  }
}
