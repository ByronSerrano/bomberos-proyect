import { z } from 'zod';

export const planWidth = 800;
export const planHeight = 500;
export const grid = 25;
export const storageKey = 'disaster-replay:floor-plans-v1';

export const tools = {
  room: { label: 'Recinto', limit: 2, hint: 'Marca dos esquinas opuestas.' },
  wall: { label: 'Muro', limit: 2, hint: 'Marca los extremos del muro.' },
  entry: { label: 'Entrada', limit: 1, hint: 'Marca un acceso para los equipos.' },
  exit: { label: 'Salida', limit: 1, hint: 'Marca una salida del recinto.' },
  hazard: { label: 'Riesgo', limit: 1, hint: 'Marca un peligro o bloqueo del ejercicio.' },
  meeting: { label: 'Reunión', limit: 1, hint: 'Marca un punto de encuentro.' },
  resource: { label: 'Recurso', limit: 1, hint: 'Ubica un recurso como un botiquín o una alarma.' },
  ingress: {
    label: 'Ruta de entrada',
    limit: 0,
    hint: 'Marca los puntos del recorrido y pulsa Terminar ruta.',
  },
  egress: {
    label: 'Ruta de evacuación',
    limit: 0,
    hint: 'Marca los puntos del recorrido y pulsa Terminar ruta.',
  },
} as const;
export type Tool = keyof typeof tools;
export type Point = [number, number];

export const scenarios = {
  Incendio: 'Identifica un acceso bloqueado y dibuja un recorrido alternativo.',
  Sismo: 'Representa una zona restringida y el punto de encuentro de una vivienda o escuela.',
  Inundación: 'Marca el sector afectado y documenta qué conexiones quedan interrumpidas.',
  'Asistencia médica': 'Ubica el incidente, el botiquín y el recorrido de acceso del equipo.',
  'Evento público': 'Ubica accesos, salidas y recursos de dos sectores de un parque o recinto.',
  'Evacuación escolar':
    'Representa aulas y puntos de reunión. Registra qué grupos requieren apoyo.',
  'Corte eléctrico': 'Identifica sectores afectados, recursos disponibles y rutas por verificar.',
} as const;

export const scenarioTypes = Object.keys(scenarios) as [
  keyof typeof scenarios,
  ...(keyof typeof scenarios)[],
];

const point = z.tuple([z.number().min(0).max(planWidth), z.number().min(0).max(planHeight)]);
const element = z
  .object({
    id: z.string(),
    kind: z.enum(Object.keys(tools) as [Tool, ...Tool[]]),
    name: z.string().max(50),
    points: z.array(point).min(1).max(500),
  })
  .refine(({ kind, points }) =>
    tools[kind].limit ? points.length === tools[kind].limit : points.length >= 2,
  );

const plan = z.object({
  id: z.string(),
  name: z.string().max(80),
  type: z.enum(scenarioTypes),
  notes: z.string().max(1000),
  site: z.string().max(120).default(''),
  occupants: z.string().max(240).default(''),
  responsible: z.string().max(120).default(''),
  objects: z.array(element),
});

export const plansSchema = z
  .object({ activeId: z.string(), cases: z.array(plan).min(1) })
  .refine(({ activeId, cases }) => cases.some(({ id }) => id === activeId));
export type PlansState = z.infer<typeof plansSchema>;
export type Plan = z.infer<typeof plan>;
export type PlanElement = z.infer<typeof element>;

export function createPlan(type: Plan['type'], name = `Ejercicio de ${type.toLowerCase()}`): Plan {
  return {
    id: crypto.randomUUID(),
    name,
    type,
    notes: scenarios[type],
    site: '',
    occupants: '',
    responsible: '',
    objects: [],
  };
}

export function loadPlans(): PlansState {
  try {
    const saved = plansSchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? 'null'));
    if (saved.success) return saved.data;
  } catch {
    // The editor can still run without access to browser storage.
  }
  const first = createPlan('Incendio');
  return { activeId: first.id, cases: [first] };
}

export function snap(x: number, y: number): Point {
  return [
    Math.min(planWidth - grid, Math.max(grid, Math.round(x / grid) * grid)),
    Math.min(planHeight - grid, Math.max(grid, Math.round(y / grid) * grid)),
  ];
}
