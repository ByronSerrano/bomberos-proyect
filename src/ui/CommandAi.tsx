import { type FormEvent, useEffect, useRef, useState } from 'react';
import { requestJson } from '@/data/client';
import { type CommandTurnResult, commandTurnResult } from '@/domain/ai-command';
import { canAfford, type Frame, type Resources, type Stage } from '@/domain/replay';
import { getLanguage, t } from '@/lib/i18n';
import { costLabel, errorMessage } from '@/lib/presentation';

interface Props {
  turnId: string;
  stage: Stage;
  frame: Frame;
  cumulative: number;
  resources: Resources;
  onApply: (choiceId: string, answer: string) => void;
}

export function CommandAi({ turnId, stage, frame, cumulative, resources, onApply }: Props) {
  const keyInput = useRef<HTMLInputElement>(null);
  const request = useRef<{ turnId: string; controller: AbortController } | null>(null);
  const [model, setModel] = useState('gpt-6.1-terra');
  const [turn, setTurn] = useState({
    id: turnId,
    answer: '',
    brief: '',
    status: '',
    assessment: null as CommandTurnResult | null,
    assessedAnswer: '',
  });
  const [busy, setBusy] = useState(false);

  if (turn.id !== turnId) {
    setTurn({
      id: turnId,
      answer: '',
      brief: '',
      status: '',
      assessment: null,
      assessedAnswer: '',
    });
    setBusy(false);
  }
  useEffect(
    () => () => {
      if (request.current?.turnId === turnId) {
        request.current.controller.abort();
        request.current = null;
      }
    },
    [turnId],
  );

  const choices = stage.choices.filter((choice) => canAfford(choice, resources));
  const match = choices.find(({ id }) => id === turn.assessment?.choiceId);
  const update = (patch: Partial<typeof turn>) =>
    setTurn((previous) => ({ ...previous, ...patch }));

  async function ask(mode: 'brief' | 'response') {
    if (request.current) return;
    const key = keyInput.current?.value.trim();
    if (!key) {
      update({ status: 'Introduce una clave válida de la API de OpenAI.' });
      keyInput.current?.focus();
      return;
    }
    const answer = turn.answer.trim();
    if (mode === 'response' && !answer) return;
    const controller = new AbortController();
    request.current = { turnId, controller };
    setBusy(true);
    update({ status: 'Consultando al facilitador…' });
    try {
      const result = commandTurnResult.parse(
        await requestJson('/api/ai/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(50000)]),
          body: JSON.stringify({
            mode,
            model,
            language: getLanguage(),
            stage: t(stage.title),
            question: t(stage.prompt),
            dilemma: turn.brief.slice(0, 650),
            observed: {
              at: frame.at,
              newDetections: frame.observations.length,
              cumulative,
              teams: resources.field,
              logistics: resources.logistics,
              analysts: resources.analysis,
            },
            choices: choices.map((choice) => ({
              id: choice.id,
              title: t(choice.title),
              resources: costLabel(choice),
            })),
            answer: mode === 'response' ? answer : '',
          }),
        }),
      );
      if (!controller.signal.aborted) {
        update(
          mode === 'brief'
            ? { brief: result.message, status: '', assessment: null, assessedAnswer: '' }
            : { assessment: result, assessedAnswer: answer, status: '' },
        );
      }
    } catch (error) {
      if (!controller.signal.aborted) update({ status: errorMessage(error) });
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <details
      className="plan-panel command-ai"
      onToggle={(event) => {
        if (!event.currentTarget.open && keyInput.current) keyInput.current.value = '';
      }}
    >
      <summary>{t('Responder con un facilitador de IA')}</summary>
      <p>
        {t(
          'La IA recibe la etapa visible y tu respuesta. Tu proyecto de OpenAI cubre el consumo. La clave se borra al cerrar el panel o salir de la Sala de mando.',
        )}
      </p>
      <form
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void ask('response');
        }}
      >
        <div className="ai-scenario-fields">
          <label className="plan-label">
            {t('Clave de API de OpenAI')}
            <input
              type="password"
              ref={keyInput}
              autoComplete="off"
              spellCheck={false}
              maxLength={300}
            />
          </label>
          <label className="plan-label">
            {t('Modelo de OpenAI')}
            <input
              value={model}
              maxLength={100}
              onChange={(event) => setModel(event.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          className="button-secondary"
          disabled={busy}
          onClick={() => void ask('brief')}
        >
          {t('Plantear un dilema para esta etapa')}
        </button>
        {turn.brief && (
          <div className="command-ai-response">
            <strong>{t('Dilema de entrenamiento')}</strong>
            <p>{turn.brief}</p>
          </div>
        )}
        <label className="plan-label">
          {t('Tu decisión en lenguaje natural')}
          <textarea
            rows={3}
            value={turn.answer}
            maxLength={500}
            disabled={busy}
            placeholder={t(
              'Ej. Informaría los puntos observados y aclararía su nivel de confianza antes de pedir más datos.',
            )}
            onChange={(event) =>
              update({ answer: event.target.value, assessment: null, assessedAnswer: '' })
            }
          />
        </label>
        <button type="submit" className="button-primary" disabled={busy || !turn.answer.trim()}>
          {t('Analizar mi decisión')}
        </button>
      </form>
      {turn.status && (
        <p className="form-help" role="status">
          {t(turn.status)}
        </p>
      )}
      {turn.assessment && (
        <div className="command-ai-response" aria-live="polite">
          <strong>{t('Lectura de tu respuesta')}</strong>
          <p>{turn.assessment.message}</p>
          {match ? (
            <button
              className="button-secondary"
              type="button"
              disabled={busy}
              onClick={() => onApply(match.id, turn.assessedAnswer)}
            >
              {t('Usar esta opción')}: {t(match.title)}
            </button>
          ) : (
            <small>{t('Puedes aclarar tu respuesta o seleccionar una opción manualmente.')}</small>
          )}
        </div>
      )}
    </details>
  );
}
