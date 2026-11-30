import { APP_NAME, BUILD_REV } from '@/appIdentity';
import kvdb from '@/kvdb';

const PANEL_ID = 'autoll-failure';

export function describeError(error: unknown): string {
  if (error instanceof Error) return error.stack || error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function panelText(detail: string): string {
  return `${APP_NAME} could not start\nBuild ${BUILD_REV}\n\n${detail}`;
}

async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Fall through to the selection copy below.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  } catch {
    // The message stays on screen either way.
  }
}

/** A visible panel. Render errors and window errors both land here. */
export function paintStartupFailure(error: unknown): void {
  const detail = describeError(error);
  const text = panelText(detail);
  let panel = document.getElementById(PANEL_ID);
  if (!panel) {
    panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'alert');
    panel.setAttribute(
      'style',
      'position:fixed;inset:12px;z-index:2147483647;overflow:auto;background:#fff;color:#111;padding:16px;border:4px solid #b91c1c;font:16px/1.4 -apple-system,sans-serif'
    );
    const pre = document.createElement('pre');
    pre.setAttribute(
      'style',
      'white-space:pre-wrap;word-break:break-word;margin:0 0 12px'
    );
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy error';
    copy.setAttribute('style', 'margin-right:8px;padding:8px 12px');
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Reset AutoLL settings';
    reset.setAttribute('style', 'padding:8px 12px');
    copy.addEventListener('click', () => {
      void copyText(pre.textContent ?? text);
    });
    reset.addEventListener('click', () => {
      const dropped = kvdb.clearOwned();
      pre.textContent = `${text}\n\nSettings cleared (${dropped.length}). Run the bookmarklet again.`;
    });
    panel.append(pre, copy, reset);
    (document.body ?? document.documentElement).appendChild(panel);
  }
  const pre = panel.querySelector('pre');
  if (pre) pre.textContent = text;
}

let installed = false;

/** Last-chance report when React never gets as far as an error boundary. */
export function installStartupGuards(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', event => {
    paintStartupFailure(event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', event => {
    paintStartupFailure(event.reason);
  });
}
