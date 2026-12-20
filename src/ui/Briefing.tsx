import { useEffect, useRef } from 'react';
import type { ResourceKind } from '@/domain/replay';
import { capacity } from '@/domain/replay';
import { t } from '@/lib/i18n';
import { resourceInfo } from '@/lib/presentation';

export const briefingStorageKey = 'disaster-replay:briefing-seen';

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenLayers: () => void;
}
export function Briefing({ open, onClose, onOpenLayers }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={dialogRef} className="briefing" aria-labelledby="briefing-title" onClose={onClose}>
      <p className="eyebrow">{t('ANTES DE EMPEZAR')}</p>
      <h2 id="briefing-title">{t('Cómo funciona el ejercicio')}</h2>
      <div className="briefing-grid">
        <section>
          <h3>{t('Objetivo')}</h3>
          <p>
            {t(
              'Practicar cómo se lee evidencia satelital durante un incendio. Cada etapa muestra detecciones reales de NASA y pide una decisión de ejercicio.',
            )}
          </p>
        </section>
        <section>
          <h3>{t('Mecánica')}</h3>
          <p>
            {t(
              'Hay hasta cuatro lecturas. Confirmas una acción por etapa. Puedes volver a ver las anteriores, pero no reescribirlas. Lo que elijas no mueve los puntos del mapa.',
            )}
          </p>
        </section>
        <section>
          <h3>{t('Recursos')}</h3>
          <ul>
            {(Object.keys(resourceInfo) as ResourceKind[]).map((kind) => (
              <li key={kind}>
                <strong>
                  {capacity[kind]} {t(resourceInfo[kind].label)}.
                </strong>{' '}
                {t(resourceInfo[kind].description)}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3>{t('Lo que el ejercicio no hace')}</h3>
          <p>
            {t(
              'No simula propagación, extinción, evacuados ni víctimas. No incluye viento, población, rutas ni una hora de publicación. La rúbrica es didáctica, no un protocolo de despacho.',
            )}
          </p>
        </section>
      </div>
      <div className="briefing-actions">
        <button type="button" className="button-primary" onClick={() => dialogRef.current?.close()}>
          {t('Entendido')}
        </button>
        <button type="button" className="button-secondary" onClick={onOpenLayers}>
          {t('Qué significa cada capa')}
        </button>
      </div>
    </dialog>
  );
}
