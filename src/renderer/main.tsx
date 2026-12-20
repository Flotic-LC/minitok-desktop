import React from 'react';
import { createRoot } from 'react-dom/client';
import { Workbench } from './components/Workbench';
import { PetSurface } from './components/PetSurface';
import './i18n';
import '@fontsource/pretendard/400.css';
import '@fontsource/pretendard/500.css';
import '@fontsource/pretendard/600.css';
import './styles/globals.css';
import './styles/global.css';
import './monaco-setup';

const isPetSurface = new URLSearchParams(window.location.search).get('surface') === 'pet';
if (isPetSurface) {
  document.documentElement.dataset.surface = 'pet';
  document.getElementById('mt-splash')?.remove();
}

const container = document.getElementById('root');
if (!container) throw new Error('root element not found');
createRoot(container).render(
  <React.StrictMode>
    {isPetSurface ? <PetSurface /> : <Workbench />}
  </React.StrictMode>,
);
