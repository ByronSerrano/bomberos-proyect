import { type FormEvent, useEffect, useRef, useState } from 'react';
import { academyCases } from '@/data/academy';
import { loadAcademyCase, loadSample, requestJson } from '@/data/client';
import { earthquakeCase, type IncidentDataset, incidentDatasetSchema } from '@/domain/incidents';
import type { Dataset } from '@/domain/models';
import { t } from '@/lib/i18n';
import { downloadJson, errorMessage } from '@/lib/presentation';
import { PanelDisclosure } from '@/ui/WorkspaceControls';

const includedId = 'bc-2023-07-12';
const choices = [
  { id: includedId, title: 'Columbia Británica' },
  { id: earthquakeCase.id, title: earthquakeCase.title },
  ...academyCases.map(({ id, title }) => ({
    id: `academy-${id}-2023-07-12`,
    title,
    academyId: id,
  })),
];

export function CommandCases({
  dataset,
  onLoad,
  onSources,
  incident,
  onIncident,
}: {
  dataset: Dataset;
  onLoad: (dataset: Dataset) => void;
  onSources: () => void;
  incident: IncidentDataset | null;
  onIncident: (dataset: IncidentDataset) => void;
}) {
  const currentValue =
    incident?.id ?? (dataset.userImported ? `imported:${dataset.id}` : dataset.id);
  const [selected, setSelected] = useState(currentValue);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function load(event: FormEvent) {
    event.preventDefault();
    if (request.current || selected === currentValue) return;
    const option = choices.find(({ id }) => id === selected);
    if (!option) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setStatus('Cargando ejercicio…');
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
      if (option.id === earthquakeCase.id) {
        const next = incidentDatasetSchema.parse(
          await requestJson('/api/incidents/manabi-2016', { signal }),
        );
        if (!controller.signal.aborted) onIncident(next);
        return;
      }
      const next =
        'academyId' in option
          ? await loadAcademyCase(option.academyId, signal)
          : await loadSample(signal);
      if (!controller.signal.aborted) onLoad(next);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        request.current = null;
      }
    }
  }

  async function importIncidents(file: File) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('El archivo supera los 2 MB.');
      const parsed = incidentDatasetSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success)
        throw new Error('El JSON no cumple el formato de incidentes de Disaster Replay.');
      if (!controller.signal.aborted)
        onIncident({ ...parsed.data, id: `imported-${crypto.randomUUID()}` });
    } catch (error) {
      if (!controller.signal.aborted)
        setStatus(
          error instanceof SyntaxError
            ? 'El archivo no contiene JSON válido.'
            : errorMessage(error),
        );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        request.current = null;
      }
    }
  }

  return (
    <form className="command-cases plan-panel" onSubmit={load} aria-busy={loading}>
      <label className="plan-label">
        {t('Ejercicio de Sala de mando')}
        <select
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
          disabled={loading}
        >
          {!choices.some(({ id }) => id === currentValue) && (
            <option value={currentValue}>{t(incident?.title ?? dataset.title)}</option>
          )}
          {choices.map(({ id, title }) => (
            <option key={id} value={id}>
              {t(title)}
            </option>
          ))}
        </select>
      </label>
      <div className="plans-actions">
        <button
          className="button-primary"
          type="submit"
          disabled={loading || selected === currentValue}
        >
          {t('Cambiar ejercicio')}
        </button>
      </div>
      <PanelDisclosure className="command-data-menu" title={t('Más datos')}>
        <label className="plan-label incident-import">
          {t('Importar incidentes JSON')}
          <input
            type="file"
            accept=".json,application/json"
            disabled={loading}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void importIncidents(file);
            }}
          />
        </label>
        <button
          className="button-secondary"
          type="button"
          onClick={() =>
            downloadJson('plantilla-incidentes.json', {
              format: 'disaster-replay-incidents-v1',
              id: 'ejemplo-inundacion',
              title: t('Ejemplo ficticio de inundación'),
              kind: 'inundacion',
              source: t('Plantilla ficticia · sustituir con registros propios'),
              center: [-1.055, -80.454],
              events: [
                {
                  id: 'evento-1',
                  at: '2020-01-01T00:00:00.000Z',
                  title: t('Reporte de ejemplo'),
                  detail: t('Sustituye estos datos por tu registro de campo o fuente oficial.'),
                  position: [-1.055, -80.454],
                },
              ],
            })
          }
        >
          {t('Descargar plantilla de incidentes')}
        </button>
        <button className="button-secondary" type="button" onClick={onSources}>
          {t('Importar o buscar otros datos')}
        </button>
      </PanelDisclosure>
      <small>{t('Cambiar de ejercicio inicia un replay nuevo.')}</small>
      {status && (
        <p className="form-help" role="status">
          {t(status)}
        </p>
      )}
    </form>
  );
}
