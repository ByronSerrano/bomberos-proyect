import { type FormEvent, useEffect, useState } from 'react';
import { requestJson } from '@/data/client';
import { loadPlans, planHeight, planWidth } from '@/domain/plans';
import {
  type Coordinates,
  duplicateForExercise,
  incidentTypes,
  loadTactical,
  localPlaces,
  type MarkerKind,
  markerKinds,
  newScenario,
  type Place,
  parseCoordinates,
  placeResults,
  recordDecision,
  type Scenario,
  tacticalKey,
} from '@/domain/tactical';
import { t } from '@/lib/i18n';
import { downloadJson, errorMessage } from '@/lib/presentation';
import { AiScenario } from '@/ui/AiScenario';
import { Icon } from '@/ui/Icon';
import { Drawing } from '@/ui/Plans';
import { TacticalMap } from '@/ui/TacticalMap';
import { ExpandWorkspace, PanelDisclosure } from '@/ui/WorkspaceControls';

type MapTool = 'Centro' | 'Ficha' | 'Mover ficha' | 'Ruta' | 'Perímetro';
const mapTools: MapTool[] = ['Centro', 'Ficha', 'Mover ficha', 'Ruta', 'Perímetro'];
const decisionInitial = { role: '', action: '', reason: '' };
const scenarioFields = [
  {
    key: 'context',
    label: 'Situación inicial',
    placeholder: 'Información disponible al iniciar el ejercicio',
  },
  {
    key: 'objective',
    label: 'Objetivo de aprendizaje',
    placeholder: 'Qué quieres practicar o evaluar',
  },
  {
    key: 'resources',
    label: 'Recursos disponibles',
    placeholder: 'Personal, vehículos y recursos del ejercicio',
  },
  {
    key: 'roles',
    label: 'Roles SCI y responsables',
    placeholder: 'Mando, operaciones, planificación y enlaces',
  },
  {
    key: 'constraints',
    label: 'Condiciones y restricciones',
    placeholder: 'Accesos, clima, datos pendientes o necesidades de apoyo',
  },
] as const;

function normalized(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function Tactical({
  onOpenPlans,
  seed,
}: {
  onOpenPlans: () => void;
  seed: Scenario | null;
}) {
  const [state, setState] = useState(() => {
    const saved = loadTactical();
    return seed && !saved.cases.some(({ id }) => id === seed.id)
      ? { activeId: seed.id, cases: [...saved.cases, seed] }
      : saved;
  });
  const [plans] = useState(loadPlans);
  const [saved, setSaved] = useState(true);
  const [template, setTemplate] = useState<Scenario['type']>('Incendio');
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchStatus, setSearchStatus] = useState('');
  const [mapTool, setMapTool] = useState<MapTool>('Centro');
  const [kind, setKind] = useState<MarkerKind>('Equipo');
  const [label, setLabel] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<Coordinates[]>([]);
  const [decision, setDecision] = useState(decisionInitial);
  const [notice, setNotice] = useState('');
  const [setupError, setSetupError] = useState('');
  const [showPlan, setShowPlan] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const selectedScenario = state.cases.find(({ id }) => id === state.activeId);
  if (!selectedScenario) throw new Error('El escenario activo no existe.');
  const current = selectedScenario;
  const linkedPlan = plans.cases.find(({ id }) => id === current.planId);
  const activeToken = current.markers.find(({ id }) => id === selected);
  const activeEvent =
    current.phase === 'run' ? current.events[current.decisions.length] : undefined;
  const canDraw = current.phase !== 'review';
  const routeTool = mapTool === 'Ruta' || mapTool === 'Perímetro';

  useEffect(() => {
    try {
      localStorage.setItem(tacticalKey, JSON.stringify(state));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [state]);

  function update(patch: Partial<Scenario>) {
    setState((previous) => ({
      ...previous,
      cases: previous.cases.map((item) => (item.id === current.id ? { ...item, ...patch } : item)),
    }));
  }

  function resetView() {
    setCoords('');
    setQuery('');
    setPlaces([]);
    setSearchStatus('');
    setDraft([]);
    setDecision(decisionInitial);
    setMapTool('Centro');
    setSelected(null);
    setLabel('');
    setShowPlan(false);
    setNotice('');
    setSetupError('');
  }

  function addScenario(next: Scenario) {
    resetView();
    setState((previous) => ({ activeId: next.id, cases: [...previous.cases, next] }));
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searching) return;
    const text = query.trim();
    const coordinate = parseCoordinates(text);
    if (coordinate.success) {
      pickPlace({ name: text, position: coordinate.data });
      return;
    }
    if (text.length < 3) {
      setSearchStatus('Escribe al menos tres caracteres.');
      return;
    }
    const local = localPlaces.filter(({ name }) => normalized(name).includes(normalized(text)));
    setPlaces(local);
    if (local.length) {
      setSearchStatus(`${local.length} resultado(s) del catálogo local.`);
      return;
    }
    setSearching(true);
    setSearchStatus('Buscando en OpenStreetMap…');
    try {
      const results = placeResults.parse(
        await requestJson(`/api/places?q=${encodeURIComponent(text)}`),
      );
      setPlaces(results);
      setSearchStatus(
        results.length
          ? 'Selecciona un resultado para centrar el mapa.'
          : 'Sin resultados. Puedes usar coordenadas.',
      );
    } catch (error) {
      setSearchStatus(
        `${errorMessage(error)} También puedes buscar Portoviejo, Manta u otra ciudad del catálogo local.`,
      );
    } finally {
      setSearching(false);
    }
  }

  function pickPlace(place: Place) {
    update({ position: place.position, location: place.name });
    setCoords('');
    setPlaces([]);
    setSearchStatus(`Mapa centrado en ${place.name}.`);
  }

  function pickPoint(position: Coordinates) {
    if (!canDraw) return;
    setNotice('');
    if (mapTool === 'Centro') {
      update({ position });
      setCoords('');
    } else if (mapTool === 'Ficha') {
      const id = crypto.randomUUID();
      update({
        markers: [...current.markers, { id, position, kind, label: label.trim() || kind }],
      });
      setSelected(id);
    } else if (mapTool === 'Mover ficha') {
      if (!activeToken) {
        setNotice('Selecciona una ficha antes de moverla.');
        return;
      }
      update({
        markers: current.markers.map((marker) =>
          marker.id === activeToken.id ? { ...marker, position } : marker,
        ),
      });
    } else if (draft.length < 500) {
      setDraft((points) => [...points, position]);
    }
  }

  function finishShape() {
    if (!routeTool || draft.length < (mapTool === 'Perímetro' ? 3 : 2)) return;
    update({
      shapes: [
        ...current.shapes,
        { id: crypto.randomUUID(), label: label.trim() || mapTool, kind: mapTool, points: draft },
      ],
    });
    setDraft([]);
  }

  function startExercise() {
    if (
      !current.title.trim() ||
      !current.events.length ||
      current.events.some((event) => !event.title.trim() || !event.detail.trim())
    ) {
      setSetupError(
        'Escribe el nombre del escenario y completa al menos un acontecimiento antes de iniciar.',
      );
      return;
    }
    setSetupError('');
    update({ phase: 'run' });
    requestAnimationFrame(() => document.getElementById('tactical-decision')?.focus());
  }

  function moveEvent(index: number, offset: -1 | 1) {
    const other = index + offset;
    const selected = current.events[index];
    const neighbor = current.events[other];
    if (!selected || !neighbor) return;
    const events = [...current.events];
    events[index] = neighbor;
    events[other] = selected;
    update({ events });
  }

  return (
    <div className="plans-view tactical-view studio-view">
      <header className="plans-header">
        <div>
          <p className="eyebrow">{t('DISASTER REPLAY · EJERCICIOS DE MESA')}</p>
          <h1>{t('Mesa táctica digital')}</h1>
          <p>
            {t(
              'Ubica el incidente, representa el despliegue y documenta las decisiones del ejercicio.',
            )}
          </p>
        </div>
        <div className="plans-actions">
          <span className="plan-save" role="status">
            {saved ? t('Guardado en este navegador') : t('Almacenamiento no disponible')}
          </span>
          <button
            type="button"
            className="button-secondary"
            onClick={() =>
              downloadJson('disaster-replay-mesa-tactica.json', {
                version: 1,
                scenario: current,
                plan: linkedPlan ?? null,
              })
            }
          >
            <Icon name="Download" />
            {` ${t('Exportar escenario')}`}
          </button>
        </div>
      </header>

      <div className="tactical-cases plan-panel">
        <label className="plan-label">
          {t('Escenario activo')}
          <select
            disabled={searching}
            value={current.id}
            onChange={(event) => {
              const id = event.target.value;
              resetView();
              setState((previous) => ({ ...previous, activeId: id }));
            }}
          >
            {state.cases.map(({ id, title }) => (
              <option key={id} value={id}>
                {t(title || 'Escenario sin nombre')}
              </option>
            ))}
          </select>
        </label>
        <PanelDisclosure className="tactical-new-case" title={t('Crear o duplicar escenario')}>
          <label className="plan-label">
            {t('Tipo de nuevo escenario')}
            <select
              value={template}
              onChange={(event) => setTemplate(event.target.value as Scenario['type'])}
            >
              {incidentTypes.map((type) => (
                <option key={type} value={type}>
                  {t(type)}
                </option>
              ))}
            </select>
          </label>
          <div className="plans-actions">
            <button
              className="button-primary"
              type="button"
              disabled={searching}
              onClick={() => addScenario(newScenario(template))}
            >
              {t('Usar plantilla')}
            </button>
            <button
              className="button-secondary"
              type="button"
              disabled={searching}
              onClick={() => addScenario(newScenario(template, false))}
            >
              {t('Crear en blanco')}
            </button>
            <button
              className="button-secondary"
              type="button"
              disabled={searching}
              onClick={() => addScenario(duplicateForExercise(current))}
            >
              {t('Duplicar')}
            </button>
          </div>
        </PanelDisclosure>
      </div>

      <div className="tactical-flow">
        <ol aria-label={t('Flujo del ejercicio')}>
          <li aria-current={current.phase === 'setup' ? 'step' : undefined}>{t('Preparar')}</li>
          <li aria-current={current.phase === 'run' ? 'step' : undefined}>{t('Ejecutar')}</li>
          <li aria-current={current.phase === 'review' ? 'step' : undefined}>{t('Revisar')}</li>
        </ol>
        <div className="plans-actions">
          <a className="text-link" href="#tactical-map-title">
            {t('Mapa')}
          </a>
          <a
            className="text-link"
            href={current.phase === 'run' ? '#tactical-decision' : '#tactical-work'}
          >
            {t(
              current.phase === 'setup'
                ? 'Ficha y eventos'
                : current.phase === 'run'
                  ? 'Decisión actual'
                  : 'Revisión final',
            )}
          </a>
        </div>
      </div>
      <AiScenario
        key={current.id}
        type={template}
        site={current.location}
        onUse={(draft, type, site) => {
          addScenario({
            ...newScenario(type, false),
            ...draft,
            generatedBy: 'openai',
            location: site,
            position: current.position,
            events: draft.events.map((item) => ({ ...item, id: crypto.randomUUID() })),
          });
        }}
      />
      <div
        className="tactical-layout studio-layout"
        data-phase={current.phase}
        data-expanded={expanded}
      >
        <section
          className="plan-panel plan-editor tactical-map-panel"
          aria-labelledby="tactical-map-title"
        >
          <div className="plan-panel-heading">
            <div>
              <h2 id="tactical-map-title">
                {showPlan && linkedPlan ? t('Croquis vinculado') : t('Mapa del escenario')}
              </h2>
              <p>
                {t(current.location || 'Zona seleccionada')} ·{' '}
                {current.position.map((part) => part.toFixed(4)).join(', ')}
              </p>
            </div>
            <div className="plans-actions">
              <ExpandWorkspace
                expanded={expanded}
                onToggle={() => setExpanded(!expanded)}
                canvas={showPlan && !!linkedPlan}
              />
              {linkedPlan && (
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => setShowPlan(!showPlan)}
                >
                  {showPlan ? t('Ver mapa') : t('Ver croquis')}
                </button>
              )}
            </div>
          </div>
          {showPlan && linkedPlan ? (
            <>
              <svg
                className="plan-board tactical-plan-preview"
                viewBox={`0 0 ${planWidth} ${planHeight}`}
                role="img"
                aria-label={linkedPlan.name}
              >
                <title>{linkedPlan.name}</title>
                {linkedPlan.objects.map((element) => (
                  <Drawing key={element.id} element={element} />
                ))}
              </svg>
              <button type="button" className="button-secondary" onClick={onOpenPlans}>
                {t('Ir a Croquis 2D')}
              </button>
            </>
          ) : (
            <>
              {canDraw && (
                <div className="tactical-map-tools">
                  <fieldset className="plan-tool-list">
                    <legend className="sr-only">{t('Herramientas del mapa')}</legend>
                    {mapTools.map((tool) => (
                      <button
                        key={tool}
                        type="button"
                        className="plan-tool"
                        aria-pressed={tool === mapTool}
                        onClick={() => {
                          setMapTool(tool);
                          setDraft([]);
                          setNotice('');
                        }}
                      >
                        {t(tool)}
                      </button>
                    ))}
                  </fieldset>
                  {(mapTool === 'Ficha' || routeTool) && (
                    <PanelDisclosure title={t('Opciones de la herramienta')}>
                      {mapTool === 'Ficha' && (
                        <label className="plan-label">
                          {t('Tipo de ficha')}
                          <select
                            value={kind}
                            onChange={(event) => setKind(event.target.value as MarkerKind)}
                          >
                            {markerKinds.map((item) => (
                              <option key={item} value={item}>
                                {t(item)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {(mapTool === 'Ficha' || routeTool) && (
                        <label className="plan-label">
                          {t('Etiqueta del elemento')}
                          <input
                            value={label}
                            maxLength={75}
                            onChange={(event) => setLabel(event.target.value)}
                          />
                        </label>
                      )}
                    </PanelDisclosure>
                  )}
                  <p className="form-help">
                    {mapTool === 'Centro' && t('Haz clic en el mapa para centrar la zona.')}
                    {mapTool === 'Ficha' && t('Haz clic en el mapa para colocar una ficha.')}
                    {mapTool === 'Mover ficha' &&
                      t('Selecciona una ficha del mapa o de la lista y haz clic en el destino.')}
                    {routeTool && t('Marca los vértices en el mapa y guarda el trazado.')}
                  </p>
                  {routeTool && (
                    <div className="plans-actions">
                      <button
                        type="button"
                        className="button-secondary"
                        disabled={draft.length < (mapTool === 'Perímetro' ? 3 : 2)}
                        onClick={finishShape}
                      >
                        {t('Guardar trazado')}
                      </button>
                      {draft.length > 0 && (
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => setDraft([])}
                        >
                          {t('Cancelar trazado')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              <TacticalMap
                position={current.position}
                markers={current.markers}
                shapes={current.shapes}
                draft={draft}
                selected={selected}
                onPick={pickPoint}
                onSelect={setSelected}
              />
              <PanelDisclosure title={t('Ubicación y coordenadas')}>
                {current.phase === 'setup' && (
                  <form className="tactical-search" onSubmit={search}>
                    <label className="plan-label">
                      {t('Buscar zona geográfica')}
                      <input
                        value={query}
                        maxLength={100}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={t('Portoviejo o latitud, longitud')}
                      />
                    </label>
                    <button type="submit" className="button-secondary" disabled={searching}>
                      <Icon name="ScanSearch" />
                      {` ${t('Buscar')}`}
                    </button>
                  </form>
                )}
                {searchStatus && (
                  <p className="form-help" role="status">
                    {t(searchStatus)}
                  </p>
                )}
                {places.length > 0 && (
                  <ul className="tactical-results">
                    {places.map((place) => (
                      <li key={`${place.name}-${place.position.join(',')}`}>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => pickPlace(place)}
                        >
                          {place.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {canDraw && (
                  <form
                    className="tactical-search"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const point = parseCoordinates(coords);
                      if (point.success) pickPoint(point.data);
                      else setNotice('Escribe latitud y longitud separadas por una coma.');
                    }}
                  >
                    <label className="plan-label">
                      {t('Coordenadas para la herramienta activa')}
                      <input
                        value={coords}
                        onChange={(event) => setCoords(event.target.value)}
                        placeholder="-1.0546, -80.4545"
                      />
                    </label>
                    <button type="submit" className="button-secondary">
                      {t('Aplicar coordenadas')}
                    </button>
                  </form>
                )}
              </PanelDisclosure>
              <small>
                {t('Cartografía y búsqueda:')}{' '}
                <a
                  className="text-link"
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenStreetMap
                </a>
                {t('. Capa satelital de referencia: NASA GIBS.')}
              </small>
            </>
          )}
          {notice && (
            <p className="form-help" role="status">
              {t(notice)}
            </p>
          )}
          <PanelDisclosure
            title={t('Elementos del mapa')}
            count={current.markers.length + current.shapes.length}
          >
            {current.markers.length === 0 && current.shapes.length === 0 && (
              <p className="plan-empty">
                {t('Usa las herramientas para añadir fichas, rutas o perímetros.')}
              </p>
            )}
            <ul className="tactical-results">
              {current.markers.map((marker) => (
                <li key={marker.id}>
                  <button
                    className="plan-tool"
                    aria-pressed={selected === marker.id}
                    type="button"
                    onClick={() => setSelected(marker.id)}
                  >
                    {t(marker.label)} · {t(marker.kind)}
                  </button>
                  {canDraw && (
                    <button
                      type="button"
                      className="button-secondary"
                      aria-label={t(`Quitar ${marker.label}`)}
                      onClick={() => {
                        update({ markers: current.markers.filter(({ id }) => id !== marker.id) });
                        setSelected(null);
                      }}
                    >
                      {t('Quitar')}
                    </button>
                  )}
                </li>
              ))}
              {current.shapes.map((shape) => (
                <li key={shape.id}>
                  <span>
                    {t(shape.label)} · {t(shape.kind)}
                  </span>
                  {canDraw && (
                    <button
                      type="button"
                      className="button-secondary"
                      aria-label={t(`Quitar ${shape.label}`)}
                      onClick={() =>
                        update({ shapes: current.shapes.filter(({ id }) => id !== shape.id) })
                      }
                    >
                      {t('Quitar')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {canDraw && activeToken && (
              <label className="plan-label">
                {t('Nombre de la ficha seleccionada')}
                <input
                  value={activeToken.label}
                  maxLength={75}
                  onChange={(event) => {
                    const name = event.target.value;
                    update({
                      markers: current.markers.map((item) =>
                        item.id === activeToken.id ? { ...item, label: name } : item,
                      ),
                    });
                  }}
                />
              </label>
            )}
          </PanelDisclosure>
        </section>

        <aside className="plan-sidebar" id="tactical-work" tabIndex={-1}>
          {current.phase === 'setup' && (
            <>
              <PanelDisclosure className="plan-panel" title={t('Ficha del escenario')}>
                {current.generatedBy && (
                  <p className="form-help">
                    {t('Escenario ficticio generado con IA. Revisa el borrador antes de iniciar.')}
                  </p>
                )}
                <label className="plan-label">
                  {t('Nombre')}
                  <input
                    value={t(current.title)}
                    maxLength={100}
                    onChange={(event) => update({ title: event.target.value })}
                  />
                </label>
                <label className="plan-label">
                  {t('Tipo de desastre')}
                  <select
                    value={current.type}
                    onChange={(event) => update({ type: event.target.value as Scenario['type'] })}
                  >
                    {incidentTypes.map((type) => (
                      <option key={type} value={type}>
                        {t(type)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="plan-label">
                  {t('Nombre de la zona')}
                  <input
                    value={current.location}
                    maxLength={150}
                    onChange={(event) => update({ location: event.target.value })}
                  />
                </label>
                {scenarioFields.map(({ key, label, placeholder }) => (
                  <label className="plan-label" key={key}>
                    {t(label)}
                    <textarea
                      rows={2}
                      value={t(current[key])}
                      placeholder={t(placeholder)}
                      maxLength={1500}
                      onChange={(event) => update({ [key]: event.target.value })}
                    />
                  </label>
                ))}
                <label className="plan-label">
                  {t('Vincular un croquis')}
                  <select
                    value={current.planId}
                    onChange={(event) => update({ planId: event.target.value })}
                  >
                    <option value="">{t('Sin croquis')}</option>
                    {plans.cases.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {t(name || 'Caso sin nombre')}
                      </option>
                    ))}
                  </select>
                </label>
              </PanelDisclosure>
              <section className="plan-panel">
                <h2>{t('Cronograma de eventos')}</h2>
                <p className="plan-empty">
                  {t('Se muestran uno a uno al registrar cada decisión.')}
                </p>
                {current.events.map((event, index) => (
                  <PanelDisclosure
                    className="tactical-event"
                    key={event.id}
                    title={event.title ? t(event.title) : t(`Evento ${index + 1}`)}
                  >
                    <label className="plan-label">
                      {t('Título')}
                      <input
                        value={t(event.title)}
                        maxLength={90}
                        onChange={(change) =>
                          update({
                            events: current.events.map((item) =>
                              item.id === event.id ? { ...item, title: change.target.value } : item,
                            ),
                          })
                        }
                      />
                    </label>
                    <label className="plan-label">
                      {t('Información que se revela')}
                      <textarea
                        rows={2}
                        value={t(event.detail)}
                        maxLength={1500}
                        onChange={(change) =>
                          update({
                            events: current.events.map((item) =>
                              item.id === event.id
                                ? { ...item, detail: change.target.value }
                                : item,
                            ),
                          })
                        }
                      />
                    </label>
                    <div className="plans-actions">
                      <button
                        type="button"
                        className="button-secondary"
                        disabled={index === 0}
                        aria-label={t(`Mover evento ${index + 1} antes`)}
                        onClick={() => moveEvent(index, -1)}
                      >
                        {t('Mover antes')}
                      </button>
                      <button
                        type="button"
                        className="button-secondary"
                        disabled={index === current.events.length - 1}
                        aria-label={t(`Mover evento ${index + 1} después`)}
                        onClick={() => moveEvent(index, 1)}
                      >
                        {t('Mover después')}
                      </button>
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() =>
                          update({ events: current.events.filter(({ id }) => id !== event.id) })
                        }
                      >
                        {`${t('Quitar evento')} `}
                        {index + 1}
                      </button>
                    </div>
                  </PanelDisclosure>
                ))}
                <div className="plans-actions">
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() =>
                      update({
                        events: [
                          ...current.events,
                          { id: crypto.randomUUID(), title: '', detail: '' },
                        ],
                      })
                    }
                  >
                    {t('Añadir evento')}
                  </button>
                  <button type="button" className="button-primary" onClick={startExercise}>
                    {t('Iniciar ejercicio')}
                  </button>
                </div>
                {setupError && (
                  <p className="form-help" role="status">
                    {t(setupError)}
                  </p>
                )}
              </section>
            </>
          )}
          {current.phase !== 'setup' && (
            <section className="plan-panel">
              <p className="eyebrow">{t(current.type)}</p>
              <h2>{t(current.title)}</h2>
              <dl className="tactical-brief">
                {scenarioFields
                  .filter(({ key }) => current[key])
                  .map(({ key, label }) => (
                    <div key={key}>
                      <dt>{t(label)}</dt>
                      <dd>{t(current[key])}</dd>
                    </div>
                  ))}
              </dl>
            </section>
          )}
          {activeEvent && (
            <section className="plan-panel" id="tactical-decision" tabIndex={-1}>
              <p className="eyebrow">
                {`${t('EVENTO')} `}
                {current.decisions.length + 1}
                {` ${t('DE')} `}
                {current.events.length}
              </p>
              <h2>{t(activeEvent.title)}</h2>
              <p className="tactical-detail">{t(activeEvent.detail)}</p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  setState((previous) => ({
                    ...previous,
                    cases: previous.cases.map((item) =>
                      item.id === current.id &&
                      item.events[item.decisions.length]?.id === activeEvent.id
                        ? recordDecision(item, decision)
                        : item,
                    ),
                  }));
                  setDecision(decisionInitial);
                }}
              >
                <label className="plan-label">
                  {t('Rol o responsable')}
                  <input
                    value={decision.role}
                    required
                    maxLength={120}
                    onChange={(event) => setDecision({ ...decision, role: event.target.value })}
                  />
                </label>
                <label className="plan-label">
                  {t('Decisión o comunicación')}
                  <textarea
                    rows={3}
                    value={decision.action}
                    required
                    maxLength={1500}
                    onChange={(event) => setDecision({ ...decision, action: event.target.value })}
                  />
                </label>
                <label className="plan-label">
                  {t('Justificación')}
                  <textarea
                    rows={3}
                    value={decision.reason}
                    required
                    maxLength={1500}
                    onChange={(event) => setDecision({ ...decision, reason: event.target.value })}
                  />
                </label>
                <button
                  className="button-primary"
                  type="submit"
                  disabled={
                    !decision.role.trim() || !decision.action.trim() || !decision.reason.trim()
                  }
                >
                  {current.decisions.length + 1 === current.events.length
                    ? t('Registrar y revisar')
                    : t('Registrar y revelar siguiente')}
                </button>
              </form>
            </section>
          )}
          {current.decisions.length > 0 && (
            <section className="plan-panel">
              <h2>
                {current.phase === 'review'
                  ? t('Revisión posterior (AAR)')
                  : t('Bitácora de decisiones')}
              </h2>
              <ol className="tactical-log">
                {current.decisions.map((item) => (
                  <li key={item.eventId}>
                    <strong>
                      {t(current.events.find(({ id }) => id === item.eventId)?.title)}
                    </strong>
                    <p>
                      {item.role} · {item.action}
                    </p>
                    <small>{item.reason}</small>
                  </li>
                ))}
              </ol>
              {current.phase === 'review' && (
                <>
                  <label className="plan-label">
                    {t('Qué funcionó')}
                    <textarea
                      rows={3}
                      value={current.wins}
                      maxLength={2500}
                      onChange={(event) => update({ wins: event.target.value })}
                    />
                  </label>
                  <label className="plan-label">
                    {t('Mejoras, responsables y seguimiento')}
                    <textarea
                      rows={3}
                      value={current.improvements}
                      maxLength={2500}
                      onChange={(event) => update({ improvements: event.target.value })}
                    />
                  </label>
                </>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
