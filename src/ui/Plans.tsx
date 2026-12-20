import { useEffect, useState } from 'react';
import {
  createPlan,
  grid,
  loadPlans,
  type Plan,
  type PlanElement,
  type Point,
  planHeight,
  planWidth,
  scenarios,
  scenarioTypes,
  snap,
  storageKey,
  type Tool,
  tools,
} from '@/domain/plans';
import { t } from '@/lib/i18n';
import { downloadJson } from '@/lib/presentation';
import { Icon } from '@/ui/Icon';
import { ExpandWorkspace, PanelDisclosure } from '@/ui/WorkspaceControls';

const toolGroups: { title: string; items: Tool[] }[] = [
  { title: 'Espacio', items: ['room', 'wall'] },
  { title: 'Marcadores', items: ['entry', 'exit', 'hazard', 'meeting', 'resource'] },
  { title: 'Recorridos', items: ['ingress', 'egress'] },
];

export function Drawing({ element }: { element: PlanElement }) {
  const { kind, name, points } = element;
  const [[x, y] = [0, 0], [endX, endY] = [x, y]] = points;
  const left = kind === 'room' ? Math.min(x, endX) : x;
  const top = kind === 'room' ? Math.min(y, endY) : y;
  return (
    <g className="plan-drawing" data-kind={kind}>
      <title>{t(name)}</title>
      {kind === 'room' ? (
        <rect x={left} y={top} width={Math.abs(endX - x)} height={Math.abs(endY - y)} rx={2} />
      ) : points.length === 1 ? (
        <circle cx={x} cy={y} r={7} />
      ) : (
        <polyline
          points={points.map((point) => point.join(',')).join(' ')}
          strokeDasharray={kind === 'wall' ? undefined : '8 4'}
          markerEnd={kind === 'wall' ? undefined : `url(#croquis-${kind})`}
        />
      )}
      <text x={Math.min(left + 11, planWidth - name.length * 8 - 4)} y={Math.max(top - 9, 16)}>
        {t(name)}
      </text>
    </g>
  );
}

export function Plans({ onExercise }: { onExercise: (plan: Plan) => void }) {
  const [state, setState] = useState(loadPlans);
  const [tool, setTool] = useState<Tool>('room');
  const [draft, setDraft] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point>([grid, grid]);
  const [label, setLabel] = useState('');
  const [notice, setNotice] = useState('');
  const [saved, setSaved] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [newType, setNewType] = useState<Plan['type']>('Sismo');
  const [history, setHistory] = useState<{ id: string; objects: PlanElement[] }[]>([]);
  const selectedCase = state.cases.find(({ id }) => id === state.activeId);
  if (!selectedCase) throw new Error('El caso activo no existe.');
  const current = selectedCase;
  const lastEdit = history.findLastIndex(({ id }) => id === current.id);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [state]);

  function update(patch: Partial<Plan>) {
    setState((previous) => ({
      ...previous,
      cases: previous.cases.map((item) => (item.id === current.id ? { ...item, ...patch } : item)),
    }));
  }

  function resetDraft() {
    setDraft([]);
    setNotice('');
  }

  function updateObjects(objects: PlanElement[]) {
    setHistory((previous) => [...previous, { id: current.id, objects: current.objects }]);
    update({ objects });
  }

  function finish(points: Point[]) {
    updateObjects([
      ...current.objects,
      {
        id: crypto.randomUUID(),
        kind: tool,
        name: label.trim() || tools[tool].label,
        points,
      },
    ]);
    resetDraft();
    setLabel('');
  }

  function place(point: Point) {
    const previous = draft.at(-1);
    if (previous?.[0] === point[0] && previous[1] === point[1]) return;
    if (tool === 'room' && previous && (previous[0] === point[0] || previous[1] === point[1])) {
      setNotice('Elige una esquina diagonal para darle ancho y alto al recinto.');
      return;
    }
    if (draft.length >= 500) {
      setNotice('Se alcanzó el límite de puntos. Termina la ruta para guardarla.');
      return;
    }
    const next = [...draft, point];
    setNotice('');
    if (next.length === tools[tool].limit) finish(next);
    else setDraft(next);
  }

  function addCase() {
    const next = createPlan(newType);
    setState((previous) => ({ activeId: next.id, cases: [...previous.cases, next] }));
    resetDraft();
    setLabel('');
  }

  function exportPlans() {
    downloadJson('croquis-disaster-replay.json', {
      version: 1,
      canvas: { width: planWidth, height: planHeight, grid },
      ...state,
    });
  }

  return (
    <div className="plans-view studio-view">
      <header className="plans-header">
        <div>
          <p className="eyebrow">{t('PLANIFICACIÓN DE EJERCICIOS')}</p>
          <h1>{t('Croquis 2D')}</h1>
          <p>
            {t(
              'Dibuja el lugar, documenta sus restricciones y prepara los recorridos del ejercicio.',
            )}
          </p>
        </div>
        <div className="plans-actions">
          <span role="status" className="plan-save">
            {saved ? t('Guardado en este navegador') : t('Almacenamiento no disponible')}
          </span>
          <button className="button-primary" type="button" onClick={() => onExercise(current)}>
            {t('Crear ejercicio con este croquis')}
          </button>
          <button className="button-secondary" type="button" onClick={exportPlans}>
            <Icon name="Download" />
            {` ${t('Exportar casos')}`}
          </button>
        </div>
      </header>

      <div className="plans-layout studio-layout" data-expanded={expanded}>
        <section className="plan-panel plan-editor" aria-labelledby="drawing-heading">
          <div className="plan-panel-heading">
            <div>
              <h2 id="drawing-heading">{t('Plano del lugar')}</h2>
              <p>{t(current.name || 'Caso sin nombre')}</p>
            </div>
            <div className="plans-actions">
              <ExpandWorkspace expanded={expanded} onToggle={() => setExpanded(!expanded)} canvas />
              <button
                className="button-secondary"
                type="button"
                disabled={lastEdit < 0}
                onClick={() => {
                  const edit = history[lastEdit];
                  if (!edit) return;
                  update({ objects: edit.objects });
                  setHistory(history.filter((_, index) => index !== lastEdit));
                  resetDraft();
                }}
              >
                <Icon name="RotateCcw" />
                {` ${t('Deshacer')}`}
              </button>
            </div>
          </div>
          <div className="plan-toolbar">
            {toolGroups.map((group) => (
              <fieldset key={group.title}>
                <legend>{t(group.title)}</legend>
                <div className="plan-tool-list">
                  {group.items.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className="plan-tool"
                      data-kind={kind}
                      aria-pressed={kind === tool}
                      onClick={() => {
                        setTool(kind);
                        resetDraft();
                      }}
                    >
                      <span aria-hidden="true" />
                      {t(tools[kind].label)}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="canvas-options">
            <PanelDisclosure title={t('Etiqueta del próximo elemento')}>
              <label className="plan-label">
                {t('Etiqueta del próximo elemento')}
                <input
                  value={label}
                  placeholder={t(tools[tool].label)}
                  maxLength={50}
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
            </PanelDisclosure>
            <label className="canvas-zoom">
              {t('Zoom del lienzo')}
              <select value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
                <option value={100}>{t('Encajar')}</option>
                {[125, 150, 200, 300].map((value) => (
                  <option key={value} value={value}>
                    {value}%
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="canvas-viewport">
            <svg
              className="plan-board"
              style={{ width: `${zoom}%` }}
              viewBox={`0 0 ${planWidth} ${planHeight}`}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: The drawing surface handles arrow keys, Enter, and Escape.
              tabIndex={0}
              role="application"
              aria-label={t('Cuadrícula del croquis')}
              aria-describedby="plan-instructions"
              onClick={(event) => {
                const bounds = event.currentTarget.getBoundingClientRect();
                const point = snap(
                  ((event.clientX - bounds.left) * planWidth) / bounds.width,
                  ((event.clientY - bounds.top) * planHeight) / bounds.height,
                );
                setCursor(point);
                place(point);
              }}
              onKeyDown={(event) => {
                const offsets: Record<string, Point> = {
                  ArrowLeft: [-grid, 0],
                  ArrowRight: [grid, 0],
                  ArrowUp: [0, -grid],
                  ArrowDown: [0, grid],
                };
                const offset = offsets[event.key];
                if (offset) {
                  event.preventDefault();
                  setCursor(snap(cursor[0] + offset[0], cursor[1] + offset[1]));
                } else if (event.key === 'Enter' && !event.repeat) {
                  event.preventDefault();
                  place(cursor);
                } else if (event.key === 'Escape') resetDraft();
              }}
            >
              <defs>
                <pattern id="croquis-grid" width={grid} height={grid} patternUnits="userSpaceOnUse">
                  <path
                    d={`M ${grid} 0 H 0 V ${grid}`}
                    fill="none"
                    stroke="var(--line-strong)"
                    strokeOpacity=".48"
                  />
                </pattern>
                {(['ingress', 'egress'] as const).map((kind) => (
                  <marker
                    key={kind}
                    id={`croquis-${kind}`}
                    data-kind={kind}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--tool-color)" />
                  </marker>
                ))}
              </defs>
              <rect width={planWidth} height={planHeight} fill="url(#croquis-grid)" />
              {[
                ...current.objects.filter(({ kind }) => kind === 'room'),
                ...current.objects.filter(({ kind }) => kind !== 'room'),
              ].map((element) => (
                <Drawing key={element.id} element={element} />
              ))}
              {draft.length > 0 && (
                <g className="plan-draft" data-kind={tool}>
                  <polyline points={draft.map((point) => point.join(',')).join(' ')} />
                  <circle cx={draft[0]?.[0]} cy={draft[0]?.[1]} r={5} />
                  {draft.length > 1 && (
                    <circle cx={draft.at(-1)?.[0]} cy={draft.at(-1)?.[1]} r={5} />
                  )}
                </g>
              )}
              <rect
                className="plan-cursor"
                x={cursor[0] - 6}
                y={cursor[1] - 6}
                width={12}
                height={12}
              />
            </svg>
          </div>
          <div className="plan-board-footer">
            <div>
              <p id="plan-instructions" role="status">
                {t(notice || tools[tool].hint)}
              </p>
              <small>
                {t('Teclado: flechas para mover, Enter para marcar y Escape para cancelar.')}
              </small>
            </div>
            <div className="plans-actions">
              {tools[tool].limit === 0 && (
                <button
                  type="button"
                  className="button-primary"
                  disabled={draft.length < 2}
                  onClick={() => finish(draft)}
                >
                  {t('Terminar ruta')}
                </button>
              )}
              {draft.length > 0 && (
                <button type="button" className="button-secondary" onClick={resetDraft}>
                  {t('Cancelar trazo')}
                </button>
              )}
            </div>
          </div>
        </section>

        <aside className="plan-sidebar">
          <PanelDisclosure className="plan-panel" title={t('Escenarios')}>
            <label className="plan-label">
              {t('Caso activo')}
              <select
                value={current.id}
                onChange={(event) => {
                  setState((previous) => ({ ...previous, activeId: event.target.value }));
                  resetDraft();
                  setLabel('');
                }}
              >
                {state.cases.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {t(name || 'Caso sin nombre')}
                  </option>
                ))}
              </select>
            </label>
            <label className="plan-label">
              {t('Plantilla para un caso nuevo')}
              <select
                value={newType}
                onChange={(event) => setNewType(event.target.value as Plan['type'])}
              >
                {scenarioTypes.map((type) => (
                  <option key={type} value={type}>
                    {t(type)}
                  </option>
                ))}
              </select>
            </label>
            <button className="button-primary" type="button" onClick={addCase}>
              {t('Crear caso')}
            </button>
          </PanelDisclosure>
          <PanelDisclosure className="plan-panel" title={t('Ficha del ejercicio')}>
            <label className="plan-label">
              {t('Nombre')}
              <input
                value={t(current.name)}
                maxLength={80}
                onChange={(event) => update({ name: event.target.value })}
              />
            </label>
            <label className="plan-label">
              {t('Lugar o nivel')}
              <input
                placeholder={t('Ej. Escuela · planta baja')}
                value={current.site}
                maxLength={120}
                onChange={(event) => update({ site: event.target.value })}
              />
            </label>
            <label className="plan-label">
              {t('Ocupantes y necesidades de apoyo')}
              <input
                placeholder={t('Ej. Grupos, movilidad, mascotas')}
                value={current.occupants}
                maxLength={240}
                onChange={(event) => update({ occupants: event.target.value })}
              />
            </label>
            <label className="plan-label">
              {t('Responsable')}
              <input
                value={current.responsible}
                maxLength={120}
                onChange={(event) => update({ responsible: event.target.value })}
              />
            </label>
            <label className="plan-label">
              {t('Objetivo y observaciones')}
              <textarea
                value={current.notes === scenarios[current.type] ? t(current.notes) : current.notes}
                rows={3}
                maxLength={1000}
                onChange={(event) => update({ notes: event.target.value })}
              />
            </label>
            <small>
              {`${t('Plantilla de')} `}
              {t(current.type.toLowerCase())} · {t(scenarios[current.type])}
            </small>
          </PanelDisclosure>
          <PanelDisclosure
            className="plan-panel"
            title={t('Elementos del plano')}
            count={current.objects.length}
          >
            {current.objects.length ? (
              <ul className="plan-elements">
                {current.objects.map(({ id, name, kind }) => (
                  <li key={id} data-kind={kind}>
                    <span>
                      <strong>{t(name)}</strong>
                      <small>{t(tools[kind].label)}</small>
                    </span>
                    <button
                      className="button-secondary"
                      type="button"
                      aria-label={t(`Quitar ${name}`)}
                      onClick={() =>
                        updateObjects(current.objects.filter((object) => object.id !== id))
                      }
                    >
                      {t('Quitar')}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="plan-empty">{t('Los elementos que dibujes aparecerán aquí.')}</p>
            )}
          </PanelDisclosure>
        </aside>
      </div>
    </div>
  );
}
