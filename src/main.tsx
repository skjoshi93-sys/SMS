import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalDeleteProvider } from './components/GlobalDeleteSystem';
import './index.css';

if (typeof document !== 'undefined') {
  document.documentElement.removeAttribute('data-look');
}
try {
  localStorage.removeItem('sms_preview_look');
} catch {
  // ignore storage errors
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <GlobalDeleteProvider>
        <App />
      </GlobalDeleteProvider>
    </ErrorBoundary>
  </StrictMode>,
);
