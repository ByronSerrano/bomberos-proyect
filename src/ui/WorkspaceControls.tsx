import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { Icon } from '@/ui/Icon';

export function PanelDisclosure({
  title,
  children,
  count,
  className = '',
}: {
  title: string;
  children: ReactNode;
  count?: number;
  className?: string;
}) {
  return (
    <details className={`workspace-disclosure ${className}`}>
      <summary>
        <span>{title}</span>
        {count !== undefined && <span className="workspace-disclosure-count">{count}</span>}
      </summary>
      <div className="workspace-disclosure-body">{children}</div>
    </details>
  );
}

export function ExpandWorkspace({
  expanded,
  onToggle,
  canvas = false,
}: {
  expanded: boolean;
  onToggle: () => void;
  canvas?: boolean;
}) {
  return (
    <button
      type="button"
      className="button-secondary workspace-expand"
      aria-pressed={expanded}
      onClick={onToggle}
    >
      <Icon name={expanded ? 'Minimize2' : 'Maximize2'} />
      {t(expanded ? 'Restaurar paneles' : canvas ? 'Ampliar lienzo' : 'Ampliar mapa')}
    </button>
  );
}
