import { type FormEvent, useMemo, useState } from 'react';
import {
  type IncidentDataset,
  type IncidentEvent,
  incidentKindLabels,
  incidentQuestions,
  incidentStages,
} from '@/domain/incidents';
import type { MapToken } from '@/domain/tactical';
import { getLanguage, t } from '@/lib/i18n';
import { downloadJson } from '@/lib/presentation';
import { Icon } from '@/ui/Icon';
import { TacticalMap } from '@/ui/TacticalMap';

type Decision = { stage: number; response: string };

const readOnlyMap = () => {};

function eventDate(value: string) {
  return new Intl.DateTimeFormat(getLanguage(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function eventLabel(event: IncidentEvent) {
  return event.magnitude === undefined
    ? t(event.title)
    : `M ${event.magnitude} · ${t(event.title)}`;
}

export function IncidentReplay({ dataset }: { dataset: IncidentDataset }) {
  const stages = useMemo(() => incidentStages(dataset), [dataset]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [response, setResponse] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const finished = decisions.length >= stages.length;
  const index = Math.min(reviewIndex, stages.length - 1);
  const current = stages[index] ?? [];
  const last = current.at(-1);
  const previous = index < decisions.length;
  const markers: MapToken[] = stages.slice(0, index + 1).flatMap((stage) =>
    stage.flatMap((event) =>
      event.position
        ? [
            {
              id: event.id,
              kind: 'Peligro',
              label: eventLabel(event),
              position: event.position,
            },
          ]
        : [],
    ),
  );
  const kind = t(incidentKindLabels[dataset.kind]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const answer = response.trim();
    if (!answer || finished || previous || index !== decisions.length) return;
    setDecisions((saved) =>
      saved.length === index ? [...saved, { stage: index, response: answer }] : saved,
    );
    setResponse('');
    setSelected(null);
    setReviewIndex(Math.min(index + 1, stages.length - 1));
  }

  function reset() {
    setDecisions([]);
    setReviewIndex(0);
    setResponse('');
    setSelected(null);
  }

  return (
    <div className="incident-replay">
      <header className="intro-row">
        <div>
          <p className="eyebrow">{kind}</p>
          <h1>{t(dataset.title)}</h1>
          <p className="intro-description">
            {dataset.sourceUrl ? (
              <a href={dataset.sourceUrl} className="text-link" target="_blank" rel="noreferrer">
                {dataset.source}
              </a>
            ) : (
              dataset.source
            )}
          </p>
        </div>
        <div className="plans-actions">
          <button className="button-secondary" type="button" onClick={reset}>
            <Icon name="RotateCcw" /> {t('Reiniciar')}
          </button>
          {finished && (
            <button
              className="button-secondary"
              type="button"
              onClick={() =>
                downloadJson(`disaster-replay-${dataset.id}.json`, { dataset, decisions })
              }
            >
              <Icon name="Download" /> {t('Exportar debrief JSON')}
            </button>
          )}
        </div>
      </header>

      <div className="incident-grid">
        <section className="plan-panel">
          <h2>{t('Mapa del escenario')}</h2>
          <TacticalMap
            position={dataset.center}
            zoom={7}
            markers={markers}
            shapes={[]}
            draft={[]}
            selected={selected}
            onPick={readOnlyMap}
            onSelect={setSelected}
          />
          <p className="form-help">
            {t(
              'Las etapas ordenan los registros por su hora de evento. La hora de publicación puede ser distinta.',
            )}
          </p>
          <nav className="incident-stages" aria-label={t('Etapas del replay')}>
            {stages.map((stage, position) => (
              <button
                className="button-secondary"
                key={stage[0]?.id}
                type="button"
                disabled={position > decisions.length}
                aria-current={position === index ? 'step' : undefined}
                onClick={() => {
                  setReviewIndex(position);
                  setSelected(null);
                }}
              >
                {t(`Etapa ${position + 1}`)}
              </button>
            ))}
          </nav>
        </section>
        <section className="plan-panel">
          <h2>{t('Registros de esta etapa')}</h2>
          <p>
            {last ? `${eventDate(last.at)} UTC · ${t(`${current.length} registros visibles`)}` : ''}
          </p>
          <ul className="incident-events">
            {current.map((event) => (
              <li key={event.id}>
                {event.position ? (
                  <button
                    type="button"
                    className="text-link"
                    aria-pressed={selected === event.id}
                    onClick={() => setSelected(event.id)}
                  >
                    {eventLabel(event)}
                  </button>
                ) : (
                  <strong>{eventLabel(event)}</strong>
                )}
                <small>
                  {eventDate(event.at)} UTC
                  {event.depthKm === undefined ? '' : ` · ${t('Profundidad')}: ${event.depthKm} km`}
                </small>
                {event.detail && <p>{event.detail}</p>}
              </li>
            ))}
          </ul>
          {previous ? (
            <div className="incident-answer">
              <h3>{t('Tu razonamiento')}</h3>
              <p>{decisions[index]?.response}</p>
              {!finished && (
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => setReviewIndex(decisions.length)}
                >
                  {t('Volver a la etapa actual')}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={submit}>
              <p>{t(incidentQuestions[dataset.kind])}</p>
              <label className="plan-label">
                {t('Tu decisión en lenguaje natural')}
                <textarea
                  rows={4}
                  value={response}
                  maxLength={1000}
                  onChange={(event) => setResponse(event.target.value)}
                  required
                />
              </label>
              <button className="button-primary" type="submit" disabled={!response.trim()}>
                {t(
                  index + 1 === stages.length
                    ? 'Registrar y revisar'
                    : 'Registrar y revelar siguiente',
                )}
              </button>
            </form>
          )}
        </section>
      </div>
      {finished && (
        <section className="plan-panel incident-answer" aria-live="polite">
          <h2>{t('Revisión posterior (AAR)')}</h2>
          <ol>
            {decisions.map((decision) => (
              <li key={decision.stage}>
                <strong>{t(`Etapa ${decision.stage + 1}`)}</strong>
                <p>{decision.response}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
