import { type FormEvent, useEffect, useRef, useState } from 'react';
import { requestJson } from '@/data/client';
import { type AiScenarioResult, aiScenarioResult } from '@/domain/ai-scenario';
import type { Scenario } from '@/domain/tactical';
import { getLanguage, t } from '@/lib/i18n';
import { errorMessage } from '@/lib/presentation';

interface Props {
  type: Scenario['type'];
  site: string;
  onUse: (result: AiScenarioResult['draft'], type: Scenario['type'], site: string) => void;
}

export function AiScenario({ type, site, onUse }: Props) {
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<
    (AiScenarioResult & { type: Scenario['type']; site: string; eventIds: string[] }) | null
  >(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const key = String(fields.get('key') ?? '').trim();
    const keyInput = form.elements.namedItem('key');
    if (keyInput instanceof HTMLInputElement) keyInput.value = '';
    if (!key) {
      setStatus('Introduce una clave válida de la API de OpenAI.');
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setStatus('Generando un borrador ficticio…');
    try {
      const response = await requestJson('/api/ai/scenario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(50000)]),
        body: JSON.stringify({
          model: String(fields.get('model') ?? ''),
          language: getLanguage(),
          type,
          site: site.slice(0, 150),
          brief: String(fields.get('brief') ?? ''),
          rounds: Number(fields.get('rounds')),
        }),
      });
      if (!controller.signal.aborted) {
        const parsed = aiScenarioResult.parse(response);
        setResult({
          ...parsed,
          type,
          site,
          eventIds: parsed.draft.events.map(() => crypto.randomUUID()),
        });
        setStatus('');
      }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <details className="plan-panel ai-scenario">
      <summary>{t('Generar escenario con mi clave de IA')}</summary>
      <p>
        {t(
          'OpenAI cobra el consumo al proyecto de tu clave. La clave se usa en esta solicitud y la aplicación no la guarda.',
        )}
      </p>
      <p>
        {t(
          'Envía a OpenAI el tipo de escenario, el nombre de la zona y tu descripción. Usa datos ficticios o públicos.',
        )}
      </p>
      <form onSubmit={generate}>
        <div className="ai-scenario-fields">
          <label className="plan-label">
            {t('Clave de API de OpenAI')}
            <input
              type="password"
              name="key"
              autoComplete="off"
              spellCheck={false}
              maxLength={300}
              required
            />
          </label>
          <label className="plan-label">
            {t('Modelo de OpenAI')}
            <input name="model" defaultValue="gpt-6.1-terra" maxLength={100} required />
          </label>
          <label className="plan-label">
            {t('Número de eventos')}
            <input name="rounds" type="number" min={2} max={5} defaultValue={3} required />
          </label>
        </div>
        <label className="plan-label">
          {t('Qué quieres practicar')}
          <textarea
            name="brief"
            rows={3}
            minLength={12}
            maxLength={650}
            required
            placeholder={t(
              'Ej. Coordinación entre equipos cuando se pierde un acceso durante un simulacro.',
            )}
          />
        </label>
        <p>
          {t(type)}
          {site ? ` · ${site}` : ''}
        </p>
        <button type="submit" className="button-primary" disabled={busy}>
          {t('Generar con mi cuenta de OpenAI')}
        </button>
      </form>
      {status && (
        <p className="form-help" role="status">
          {t(status)}
        </p>
      )}
      {result && (
        <div className="ai-scenario-preview">
          <p className="eyebrow">{t('BORRADOR FICTICIO GENERADO CON IA')}</p>
          <h2>{result.draft.title}</h2>
          <p>{result.draft.context}</p>
          <ol>
            {result.draft.events.map((item, index) => (
              <li key={result.eventIds[index]}>
                <strong>{item.title}</strong>
                <p>{item.detail}</p>
              </li>
            ))}
          </ol>
          {result.usage && (
            <p>
              {t(
                `Tokens informados: ${result.usage.input_tokens} de entrada y ${result.usage.output_tokens} de salida.`,
              )}
            </p>
          )}
          <button
            className="button-secondary"
            type="button"
            disabled={busy}
            onClick={() => {
              onUse(result.draft, result.type, result.site);
              setResult(null);
            }}
          >
            {t('Usar como escenario editable')}
          </button>
        </div>
      )}
    </details>
  );
}
