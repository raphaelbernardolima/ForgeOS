import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import '@/styles/index.css';

// Auto-refresh once when a newer PWA Service Worker activates so users never stay stuck on stale cached builds
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let hasReloadedForSw = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hasReloadedForSw) return;
    hasReloadedForSw = true;
    window.location.reload();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
