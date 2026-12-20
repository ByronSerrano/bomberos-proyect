import type { ReactNode } from 'react';
import type { View } from '@/domain/workspace';
import { type Language, t } from '@/lib/i18n';
import { Icon, type IconName } from '@/ui/Icon';
import type { Theme } from '@/ui/theme';

interface Props {
  view: View;
  ready: boolean;
  completed: boolean;
  theme: Theme;
  language: Language;
  onLanguage: (language: Language) => void;
  onNavigate: (view: View) => void;
  onBriefing: () => void;
  onToggleTheme: () => void;
  children: ReactNode;
}
const tabs: { view: View; label: string; icon: IconName }[] = [
  { view: 'workspace', label: 'Sala de mando', icon: 'Compass' },
  { view: 'tactical', label: 'Mesa táctica', icon: 'Focus' },
  { view: 'plans', label: 'Croquis 2D', icon: 'MapPin' },
  { view: 'sources', label: 'Fuentes y datos', icon: 'Database' },
];
export function Layout({
  view,
  ready,
  completed,
  theme,
  language,
  onLanguage,
  onNavigate,
  onBriefing,
  onToggleTheme,
  children,
}: Props) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('Saltar al contenido')}
      </a>
      <header className="topbar">
        <a
          className="brand"
          href="/"
          aria-label={t('Disaster Replay, inicio')}
          onClick={(event) => {
            if (!ready || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onNavigate('workspace');
          }}
        >
          <span className="brand-symbol">
            <Icon name="Flame" />
          </span>
          <span>
            disaster<span className="brand-rest">replay</span>
            <small>{t('OBSERVAR. DECIDIR. APRENDER.')}</small>
          </span>
        </a>
        <nav aria-label={t('Secciones')}>
          <button type="button" className="nav-tab briefing-tab" onClick={onBriefing}>
            <Icon name="BookOpen" />{' '}
            <span className="max-[540px]:sr-only">{t('Cómo funciona')}</span>
          </button>
          {tabs.map((tab) => (
            <button
              key={tab.view}
              type="button"
              className={`nav-tab ${view === tab.view ? 'active' : ''}`}
              aria-current={view === tab.view ? 'page' : undefined}
              disabled={!ready && tab.view !== 'plans' && tab.view !== 'tactical'}
              onClick={() => onNavigate(tab.view)}
            >
              <Icon name={tab.icon} /> {t(tab.label)}
            </button>
          ))}
          {completed && (
            <button
              type="button"
              className={`nav-tab ${view === 'debrief' ? 'active' : ''}`}
              aria-current={view === 'debrief' ? 'page' : undefined}
              disabled={!ready}
              onClick={() => onNavigate('debrief')}
            >
              <Icon name="Check" /> Debrief
            </button>
          )}
        </nav>
        <div className="topbar-tools">
          <select
            className="language-select"
            aria-label={t('Selector de idioma')}
            value={language}
            onChange={(event) => onLanguage(event.target.value === 'en' ? 'en' : 'es')}
          >
            <option value="es" lang="es">
              Español
            </option>
            <option value="en" lang="en">
              English
            </option>
          </select>
          <button
            type="button"
            className="theme-switch"
            aria-pressed={theme === 'dark'}
            onClick={onToggleTheme}
          >
            <Icon name={theme === 'dark' ? 'Moon' : 'Sun'} />
            <span className="max-[540px]:sr-only">
              {theme === 'dark' ? t('Tema oscuro') : t('Tema claro')}
            </span>
          </button>
          <span className="local-tag">
            <i />
            {` ${t('ENTORNO LOCAL')}`}
          </span>
        </div>
      </header>
      <main id="main-content" className="page-wrap" tabIndex={-1}>
        {children}
      </main>
      <footer className="page-footer">
        <span>NASA FIRMS · EONET · GIBS</span>
        <span>{t('Observaciones reales · recursos y evaluación didácticos')}</span>
        <span>Disaster Replay / v0.2</span>
        <span className="project-credit">Byron Serrano · Johannes Carofilis — Kriuu</span>
      </footer>
    </>
  );
}
