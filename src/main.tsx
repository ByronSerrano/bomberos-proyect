import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';
import { readLanguage, setLanguage } from '@/lib/i18n';
import '@/style.css';

const root = document.getElementById('app');
setLanguage(readLanguage());
if (!root) throw new Error('No se encontró el contenedor de la aplicación.');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
