import { lazy, Suspense, useEffect, useReducer, useState } from 'react';
import { loadSample } from '@/data/client';
import type { IncidentDataset } from '@/domain/incidents';
import type { Dataset } from '@/domain/models';
import type { Plan } from '@/domain/plans';
import { incidentTypes, newScenario, type Scenario } from '@/domain/tactical';
import {
  initialWorkspace,
  prepareSession,
  type WorkspaceState,
  workspaceReducer,
} from '@/domain/workspace';
import { getLanguage, type Language, setLanguage, t } from '@/lib/i18n';
import { errorMessage } from '@/lib/presentation';
import { Briefing, briefingStorageKey } from '@/ui/Briefing';
import { Debrief } from '@/ui/Debrief';
import { Layout } from '@/ui/Layout';
import { Plans } from '@/ui/Plans';
import { Sources } from '@/ui/Sources';
import { applyTheme, persistTheme, readStoredTheme, type Theme } from '@/ui/theme';
import { Workspace } from '@/ui/Workspace';

const Tactical = lazy(() =>
  import('@/ui/Tactical').then(({ Tactical }) => ({ default: Tactical })),
);

export function App() {
  const [state, dispatch] = useReducer(
    workspaceReducer,
    initialWorkspace,
    (initial): WorkspaceState =>
      new URLSearchParams(window.location.search).get('vista') === 'croquis'
        ? { ...initial, view: 'plans' }
        : initial,
  );
  const [attempt, setAttempt] = useState(0);
  const [incident, setIncident] = useState<IncidentDataset | null>(null);
  const [language, updateLanguage] = useState(getLanguage);
  const [tacticalSeed, setTacticalSeed] = useState<Scenario | null>(null);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => readStoredTheme());
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  useEffect(() => {
    if (state.view !== 'sources' || window.location.hash !== '#capas') window.scrollTo(0, 0);
  }, [state.view]);
  useEffect(() => {
    try {
      if (
        new URLSearchParams(window.location.search).get('vista') !== 'croquis' &&
        localStorage.getItem(briefingStorageKey) !== '1'
      )
        setBriefingOpen(true);
    } catch {
      setBriefingOpen(true);
    }
  }, []);
  useEffect(() => {
    function openLayers() {
      window.location.hash = 'capas';
      dispatch({ type: 'navigate', view: 'sources' });
    }
    window.addEventListener('disaster-replay:layers', openLayers);
    return () => window.removeEventListener('disaster-replay:layers', openLayers);
  }, []);
  function toggleTheme() {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    persistTheme(next);
    setTheme(next);
  }
  function exerciseFromPlan(plan: Plan) {
    const type = incidentTypes.find((item) => item === plan.type) ?? 'Multiamenaza';
    const draft = newScenario(type);
    setTacticalSeed({
      ...draft,
      title: plan.name || draft.title,
      location: plan.site,
      objective: plan.notes,
      roles: plan.responsible,
      context: plan.occupants ? `Ocupantes y necesidades de apoyo: ${plan.occupants}` : '',
      planId: plan.id,
    });
    dispatch({ type: 'navigate', view: 'tactical' });
  }
  function dismissBriefing() {
    try {
      localStorage.setItem(briefingStorageKey, '1');
    } catch {
      // Si el almacenamiento está bloqueado, el botón Cómo funciona sigue abriendo el diálogo.
    }
    setBriefingOpen(false);
  }
  function exerciseFromDataset(dataset: Dataset) {
    const [west, south, east, north] = dataset.bbox;
    setTacticalSeed({
      ...newScenario('Incendio forestal'),
      title: `Ejercicio · ${dataset.title}`.slice(0, 100),
      location: dataset.title.slice(0, 150),
      position: [Math.min(85, Math.max(-85, (south + north) / 2)), (west + east) / 2],
      context: `${dataset.subtitle}\n${dataset.observations.length} observaciones térmicas en el sector.\nFuente declarada: ${dataset.sourceUrl}`,
      objective:
        'Relacionar las observaciones del ejercicio con la planificación y registrar los datos pendientes.',
    });
    dispatch({ type: 'navigate', view: 'tactical' });
  }
  useEffect(() => {
    // Changing the attempt counter explicitly retries the initial request.
    void attempt;
    const controller = new AbortController();
    loadSample(controller.signal)
      .then((dataset) => {
        if (!controller.signal.aborted)
          dispatch({ type: 'load', session: prepareSession(dataset) });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) dispatch({ type: 'error', message: errorMessage(error) });
      });
    return () => controller.abort();
  }, [attempt]);
  const session = state.session;
  const showReplayStatus = state.view !== 'plans' && state.view !== 'tactical';
  const completed = !incident && !!session && session.history.length === session.frames.length;
  return (
    <>
      <Layout
        view={state.view}
        ready={!!session}
        completed={completed}
        theme={theme}
        language={language}
        onLanguage={(next: Language) => {
          setLanguage(next);
          updateLanguage(next);
        }}
        onNavigate={(view) => dispatch({ type: 'navigate', view })}
        onBriefing={() => setBriefingOpen(true)}
        onToggleTheme={toggleTheme}
      >
        {showReplayStatus && state.error && (
          <div className="notice" role="alert">
            {t(state.error)}
            {!session && (
              <button
                type="button"
                className="button-secondary"
                onClick={() => setAttempt((value) => value + 1)}
              >
                {t('Reintentar')}
              </button>
            )}
          </div>
        )}
        {showReplayStatus && !session && !state.error && (
          <section className="loading-state" role="status">
            <p className="eyebrow">{t('NASA FIRMS · CASO REPRODUCIBLE')}</p>
            <h1>{t('Preparando el replay.')}</h1>
            <p>{t('Cargando las observaciones satelitales…')}</p>
          </section>
        )}
        {session && state.view === 'workspace' && (
          <Workspace
            state={state}
            dispatch={dispatch}
            incident={incident}
            onIncident={setIncident}
          />
        )}
        {state.view === 'plans' && <Plans onExercise={exerciseFromPlan} />}
        {state.view === 'tactical' && (
          <Suspense fallback={<p role="status">{t('Cargando mesa táctica…')}</p>}>
            <Tactical
              seed={tacticalSeed}
              onOpenPlans={() => dispatch({ type: 'navigate', view: 'plans' })}
            />
          </Suspense>
        )}
        {session && state.view === 'sources' && (
          <Sources
            dataset={session.dataset}
            onExercise={() => exerciseFromDataset(session.dataset)}
            onBack={() => dispatch({ type: 'navigate', view: 'workspace' })}
            onDataset={(dataset, message) => {
              const next = prepareSession(dataset);
              setIncident(null);
              dispatch(
                message
                  ? { type: 'load', session: next, message }
                  : { type: 'load', session: next },
              );
            }}
          />
        )}
        {session && state.view === 'debrief' && completed && (
          <Debrief
            session={session}
            onRestart={() => dispatch({ type: 'restart' })}
            onReview={() => dispatch({ type: 'review' })}
          />
        )}
      </Layout>
      <Briefing
        open={briefingOpen}
        onClose={dismissBriefing}
        onOpenLayers={() => {
          dismissBriefing();
          window.location.hash = 'capas';
          dispatch({ type: 'navigate', view: 'sources' });
        }}
      />
    </>
  );
}
