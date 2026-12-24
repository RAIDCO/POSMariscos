import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { nameSplash } from './splash';
import './styles.css';

nameSplash();

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
