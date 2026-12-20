import { z } from 'zod';

export const tacticalKey = 'disaster-replay:tactical-v1';
export const incidentTypes = [
  'Incendio',
  'Incendio forestal',
  'Sismo',
  'Inundación',
  'Rescate',
  'Asistencia médica',
  'Evento público',
  'Corte eléctrico',
  'Multiamenaza',
] as const;

export const coordinates = z.tuple([z.number().min(-85).max(85), z.number().min(-180).max(180)]);
export type Coordinates = z.infer<typeof coordinates>;
export const placeResults = z.array(z.object({ name: z.string(), position: coordinates })).max(5);
export type Place = z.infer<typeof placeResults>[number];

export const markerKinds = [
  'Equipo',
  'Vehículo',
  'Ambulancia',
  'Puesto de mando',
  'Puesto de asistencia',
  'Peligro',
  'Punto de reunión',
  'Personas',
  'Recurso',
] as const;
export type MarkerKind = (typeof markerKinds)[number];
const marker = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(markerKinds),
  position: coordinates,
});
const shape = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(['Ruta', 'Perímetro']),
  points: z.array(coordinates).min(2).max(500),
});
const event = z.object({ id: z.string(), title: z.string(), detail: z.string() });
const decision = z.object({
  eventId: z.string(),
  action: z.string(),
  reason: z.string(),
  role: z.string(),
  at: z.iso.datetime(),
});

const scenario = z
  .object({
    id: z.string(),
    title: z.string(),
    generatedBy: z.literal('openai').optional(),
    type: z.enum(incidentTypes),
    location: z.string(),
    position: coordinates,
    context: z.string(),
    objective: z.string(),
    resources: z.string(),
    roles: z.string(),
    constraints: z.string(),
    planId: z.string(),
    events: z.array(event),
    markers: z.array(marker),
    shapes: z.array(shape),
    decisions: z.array(decision),
    phase: z.enum(['setup', 'run', 'review']),
    wins: z.string(),
    improvements: z.string(),
  })
  .refine(
    (value) =>
      value.decisions.every(({ eventId }, index) => value.events[index]?.id === eventId) &&
      (value.phase !== 'run' || value.events.length > value.decisions.length),
  );

export const tacticalSchema = z
  .object({ activeId: z.string(), cases: z.array(scenario).min(1) })
  .refine(({ activeId, cases }) => cases.some(({ id }) => id === activeId));
export type TacticalState = z.infer<typeof tacticalSchema>;
export type Scenario = z.infer<typeof scenario>;
export type ExerciseEvent = z.infer<typeof event>;
export type MapToken = z.infer<typeof marker>;
export type MapShape = z.infer<typeof shape>;

export const localPlaces: Place[] = [
  { name: 'Portoviejo, Manabí', position: [-1.0546, -80.4545] },
  { name: 'Manta, Manabí', position: [-0.9677, -80.7089] },
  { name: 'Chone, Manabí', position: [-0.6982, -80.0936] },
  { name: 'Pedernales, Manabí', position: [0.0717, -80.0521] },
  { name: 'Quito, Pichincha', position: [-0.2202, -78.5123] },
  { name: 'Guayaquil, Guayas', position: [-2.1709, -79.9224] },
  { name: 'Cuenca, Azuay', position: [-2.9006, -79.0045] },
];

const templateEvents: Record<Scenario['type'], [string, string]> = {
  Incendio: [
    'Aviso inicial de humo en el sector.',
    'Un acceso previsto queda restringido en el ejercicio.',
  ],
  'Incendio forestal': [
    'Llega un reporte inicial aún sin confirmar.',
    'El facilitador comunica un cambio en el acceso disponible.',
  ],
  Sismo: [
    'Se reportan interrupciones de comunicaciones.',
    'Un participante informa que una zona antes disponible queda restringida.',
  ],
  Inundación: [
    'Se reporta acumulación de agua en un sector.',
    'Una conexión del croquis queda fuera de servicio.',
  ],
  Rescate: [
    'Se recibe una solicitud de apoyo con ubicación incompleta.',
    'Llega una actualización con la ubicación del ejercicio.',
  ],
  'Asistencia médica': [
    'Se recibe un aviso desde un punto del recinto.',
    'Un equipo solicita confirmar el acceso y el punto de encuentro.',
  ],
  'Evento público': [
    'El facilitador comunica una concentración de asistentes en un sector.',
    'Una salida prevista queda restringida en el ejercicio.',
  ],
  'Corte eléctrico': [
    'Se reporta pérdida de energía en un sector.',
    'Un recurso planificado deja de estar disponible.',
  ],
  Multiamenaza: [
    'Llegan dos reportes simultáneos de distintas zonas.',
    'El equipo coordinador solicita priorizar las solicitudes pendientes.',
  ],
};

export function newScenario(type: Scenario['type'], useTemplate = true): Scenario {
  return {
    id: crypto.randomUUID(),
    title: useTemplate ? `Ejercicio de ${type.toLowerCase()}` : 'Nuevo escenario',
    type,
    location: useTemplate ? 'Portoviejo, Manabí' : '',
    position: [-1.0546, -80.4545],
    context: '',
    objective: '',
    resources: '',
    roles: '',
    constraints: '',
    planId: '',
    events: useTemplate
      ? templateEvents[type].map((detail, index) => ({
          id: crypto.randomUUID(),
          title: index ? 'Cambio de condiciones' : 'Reporte inicial',
          detail,
        }))
      : [],
    markers: [],
    shapes: [],
    decisions: [],
    phase: 'setup',
    wins: '',
    improvements: '',
  };
}

export function loadTactical(): TacticalState {
  try {
    const parsed = tacticalSchema.safeParse(
      JSON.parse(localStorage.getItem(tacticalKey) ?? 'null'),
    );
    if (parsed.success) return parsed.data;
  } catch {
    // A session can still be exported when browser storage is unavailable.
  }
  const initial = newScenario('Sismo');
  return { activeId: initial.id, cases: [initial] };
}

export function duplicateForExercise(source: Scenario): Scenario {
  return {
    ...source,
    id: crypto.randomUUID(),
    title: `${source.title.slice(0, 90)} · copia`,
    decisions: [],
    phase: 'setup',
    wins: '',
    improvements: '',
  };
}

export function recordDecision(
  scenario: Scenario,
  input: Pick<Scenario['decisions'][number], 'role' | 'action' | 'reason'>,
): Scenario {
  const event = scenario.events[scenario.decisions.length];
  if (
    scenario.phase !== 'run' ||
    !event ||
    !input.role.trim() ||
    !input.action.trim() ||
    !input.reason.trim()
  ) {
    return scenario;
  }
  const decisions = [
    ...scenario.decisions,
    { ...input, eventId: event.id, at: new Date().toISOString() },
  ];
  return {
    ...scenario,
    decisions,
    phase: decisions.length === scenario.events.length ? 'review' : 'run',
  };
}

export function parseCoordinates(value: string) {
  const parts = value.split(',').map((part) => part.trim());
  return coordinates.safeParse(parts.map((part) => (part ? Number(part) : Number.NaN)));
}
