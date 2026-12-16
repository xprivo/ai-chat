import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import 'katex/dist/katex.min.css';
import { initializeCapacitor } from './utils/capacitorInit';
import { flushPendingSync } from './utils/cloudSync';

const applyInitialTheme = () => {
  const root = document.documentElement;
  const storedTheme = localStorage.getItem('theme') || 'system';
  const isDark = storedTheme === 'dark' ||
    (storedTheme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  root.classList.remove('dark', 'light');

  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.add('light');
  }

};

window.addEventListener('beforeunload', () => {
  flushPendingSync();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    flushPendingSync();
  }
});

(async () => {
  await initializeCapacitor();
  applyInitialTheme();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
})();