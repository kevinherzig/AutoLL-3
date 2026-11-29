import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { applyAppIdentity } from './appIdentity';
import {
  ensureForkBoot,
  silenceDocumentWrite,
  watchForUpstreamBuild,
} from './bootOrigin';
import App from './components/App';
import StartupErrorBoundary from './components/StartupError';
import { installStartupGuards, paintStartupFailure } from './startupGuard';

installStartupGuards();
silenceDocumentWrite();

try {
  main();
} catch (error) {
  paintStartupFailure(error);
}

function main() {
  if (!document.body) {
    setTimeout(main, 100);
    return;
  }

  if (!ensureForkBoot(import.meta.url)) return;
  if (watchForUpstreamBuild()) return;
  addViewportMeta();
  applyAppIdentity();
  createAppRoot().render(
    <StrictMode>
      <StartupErrorBoundary>
        <App />
      </StartupErrorBoundary>
    </StrictMode>
  );
  document.getElementById('autoll-boot')?.remove();
}

function addViewportMeta() {
  const meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content =
    'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
  document.head.appendChild(meta);
}

function createAppRoot() {
  return createRoot(document.body.appendChild(document.createElement('div')));
}
