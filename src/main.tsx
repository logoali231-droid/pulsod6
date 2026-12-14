import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const url = new URL('sw.js', window.location.href).href;
    navigator.serviceWorker.register(url).catch(() => {
      /* offline indisponível neste contexto */
    });
  });
}
