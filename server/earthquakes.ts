import { ApiError } from '@server/nasa';
import { z } from 'zod';
import { earthquakeCase, type IncidentDataset, incidentDatasetSchema } from '@/domain/incidents';

const earthquakes = z.object({
  features: z
    .array(
      z.object({
        id: z.string(),
        properties: z.object({ mag: z.number(), time: z.number(), place: z.string().nullable() }),
        geometry: z.object({
          type: z.literal('Point'),
          coordinates: z.tuple([z.number(), z.number(), z.number()]),
        }),
      }),
    )
    .min(1)
    .max(500),
});

let request: Promise<IncidentDataset> | undefined;

async function downloadManabi(): Promise<IncidentDataset> {
  try {
    const result = await fetch(earthquakeCase.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(18000),
    });
    if (!result.ok) throw new Error('USGS request failed');
    const data = earthquakes.parse(await result.json());
    return incidentDatasetSchema.parse({
      format: 'disaster-replay-incidents-v1',
      id: earthquakeCase.id,
      kind: 'sismo',
      title: earthquakeCase.title,
      source: earthquakeCase.source,
      sourceUrl: earthquakeCase.url,
      center: [-0.371, -79.94],
      events: data.features.map(({ id, properties, geometry }) => {
        const [lng, lat, depthKm] = geometry.coordinates;
        return {
          id,
          at: new Date(properties.time).toISOString(),
          title: properties.place || 'Sismo registrado',
          position: [lat, lng],
          magnitude: properties.mag,
          depthKm,
        };
      }),
    });
  } catch {
    throw new ApiError(
      502,
      'No se pudo cargar el caso sísmico de USGS. El ejercicio actual sigue disponible.',
    );
  }
}

export function getManabi() {
  request ??= downloadManabi().catch((error: unknown) => {
    request = undefined;
    throw error;
  });
  return request;
}
