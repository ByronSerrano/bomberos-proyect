import { ApiError } from '@server/nasa';
import { z } from 'zod';
import { coordinates, type Place } from '@/domain/tactical';

const resultsSchema = z.array(
  z.object({ display_name: z.string(), lat: z.string(), lon: z.string() }),
);
const cache = new Map<string, { expires: number; results: Place[] }>();
let lastRequest = 0;

export async function searchPlaces(query: string, endpoint: string): Promise<Place[]> {
  const key = query.trim().toLocaleLowerCase('es');
  if (key.length < 3 || key.length > 100)
    throw new ApiError(400, 'Escribe un lugar de 3 a 100 caracteres.');
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.results;
  const now = Date.now();
  if (now - lastRequest < 1000)
    throw new ApiError(429, 'Espera un momento antes de volver a buscar.');
  lastRequest = now;
  try {
    const url = new URL(endpoint);
    url.searchParams.set('q', key);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '5');
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'DisasterReplay/0.2 (local emergency-training exercise)',
        'Accept-Language': 'es',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Geocoding failed');
    const results = resultsSchema
      .parse(await response.json())
      .slice(0, 5)
      .flatMap((result) => {
        const position = coordinates.safeParse([Number(result.lat), Number(result.lon)]);
        return position.success ? [{ name: result.display_name, position: position.data }] : [];
      });
    if (cache.size >= 100) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, { results, expires: now + 86400000 });
    return results;
  } catch {
    throw new ApiError(
      502,
      'La búsqueda externa no está disponible. Puedes usar coordenadas o seleccionar un punto en el mapa.',
    );
  }
}
