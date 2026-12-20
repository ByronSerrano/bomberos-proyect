import { z } from 'zod';
import { coordinates } from '@/domain/tactical';

export const earthquakeCase = {
  id: 'manabi-2016-usgs',
  title: 'Manabí 2016 · Sismo',
  url: 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2016-04-16T23%3A58%3A00&endtime=2016-04-20T00%3A00%3A00&minlatitude=-1.8&maxlatitude=1.2&minlongitude=-81.5&maxlongitude=-78.8&minmagnitude=4&eventtype=earthquake&orderby=time-asc&limit=500',
  source: 'USGS Earthquake Catalog',
};

export const incidentKinds = [
  'sismo',
  'inundacion',
  'deslizamiento',
  'volcan',
  'tormenta',
  'incendio',
  'otro',
] as const;
export const incidentKindLabels: Record<(typeof incidentKinds)[number], string> = {
  sismo: 'Sismo',
  inundacion: 'Inundación',
  deslizamiento: 'Deslizamiento',
  volcan: 'Actividad volcánica',
  tormenta: 'Tormenta',
  incendio: 'Incendio',
  otro: 'Otro incidente',
};
const incidentEvent = z.object({
  id: z.string().min(1).max(120),
  at: z.iso.datetime(),
  title: z.string().min(1).max(200),
  detail: z.string().max(1800).optional(),
  position: coordinates.optional(),
  magnitude: z.number().optional(),
  depthKm: z.number().optional(),
});
export const incidentDatasetSchema = z
  .object({
    format: z.literal('disaster-replay-incidents-v1'),
    id: z.string().min(1).max(100),
    title: z.string().min(1).max(140),
    kind: z.enum(incidentKinds),
    source: z.string().min(1).max(180),
    sourceUrl: z.url({ protocol: /^https$/ }).optional(),
    center: coordinates,
    events: z.array(incidentEvent).min(1).max(500),
  })
  .refine(({ events }) => new Set(events.map(({ id }) => id)).size === events.length);
export type IncidentDataset = z.infer<typeof incidentDatasetSchema>;
export type IncidentEvent = z.infer<typeof incidentEvent>;

export function incidentStages(data: IncidentDataset): IncidentEvent[][] {
  const ordered = [...data.events].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id),
  );
  const size = Math.ceil(ordered.length / 4);
  return Array.from({ length: Math.ceil(ordered.length / size) }, (_, index) =>
    ordered.slice(index * size, (index + 1) * size),
  );
}

export const incidentQuestions: Record<IncidentDataset['kind'], string> = {
  sismo:
    '¿Qué comunicarías sobre los sismos registrados y qué información local falta para evaluar su impacto?',
  inundacion:
    '¿Qué sectores reportados priorizarías para verificar y qué información falta sobre accesos y ocupantes?',
  deslizamiento: '¿Qué reportes de terreno y acceso pedirías antes de actualizar la planificación?',
  volcan: '¿Qué cambios documentarías y qué información confirmaría la entidad de monitoreo?',
  tormenta: '¿Qué reportes compararías y qué recursos o contactos quedan por confirmar?',
  incendio: '¿Qué registro comunicarías y qué datos quedan por verificar sobre el incidente?',
  otro: '¿Qué se puede afirmar con estos registros y qué información necesitas antes de actualizar el plan?',
};
