// src/main.jsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app.jsx';

const root = createRoot(document.getElementById('root'));
root.render(<App />);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    if (import.meta.env.DEV) {
      // A production service worker must not cache Vite's unversioned source files.
      const hadController = Boolean(navigator.serviceWorker.controller);
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith('shell-app-shell-') || name.startsWith('runtime-app-shell-')).map((name) => caches.delete(name)));
      if (hadController && !sessionStorage.getItem('rail-dev-sw-cleared')) {
        sessionStorage.setItem('rail-dev-sw-cleared', '1');
        window.location.reload();
      }
    } else {
      navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW registration failed:', e));
    }
  });
}
