import { PAGES_BASE } from '@/appIdentity';

/** This fork's pages, with the trailing slash the bookmarklet concatenates. */
export const FORK_BASE = `${PAGES_BASE}/`;

/**
 * Origins whose bundle must not boot on this phone's Disney tab.
 *
 * Upstream AutoLL-3 is served from mbs1234.github.io. BG1 and AutoLL-2 use
 * joelface.github.io. A stored boot URL, cached script, or service worker from
 * either of those is what a first bookmarklet tap was restoring.
 */
const FOREIGN_ORIGIN =
  /mbs1234\.github\.io|joelface\.github\.io|github\.io\/(?:AutoLL-3|AutoLL-2|bg1)/;

const BOOT_KEY = /base|boot|origin|bundle|cache|html|script/i;

export function isForeignBoot(
  key: string,
  value: string,
  forkBase = FORK_BASE
): boolean {
  const foreign = FOREIGN_ORIGIN.test(`${key} ${value}`);
  if (!foreign) return false;
  if (value.startsWith(forkBase)) return false;
  if (BOOT_KEY.test(key)) return true;
  return /^https?:\/\//.test(value.trim()) && value.length < 300;
}

type BootStore = {
  length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  removeItem(key: string): void;
};

/** Drop boot records that name a build other than this fork. Party data stays. */
export function purgeForeignBoot(
  store: BootStore,
  forkBase = FORK_BASE
): string[] {
  const drop: string[] = [];
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (!key) continue;
    const value = store.getItem(key) ?? '';
    if (isForeignBoot(key, value, forkBase)) drop.push(key);
  }
  for (const key of drop) store.removeItem(key);
  return drop;
}

/** Whether `scriptUrl` is this fork, or a local dev server. */
export function bundleMatchesFork(
  scriptUrl: string | undefined,
  forkBase = FORK_BASE
): boolean {
  if (!scriptUrl) return true;
  if (scriptUrl.startsWith(forkBase)) return true;
  try {
    const host = new URL(scriptUrl).hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

declare global {
  interface Window {
    __AUTOLL_BASE__?: string;
  }
}

/**
 * Forget another build's boot cache, and refuse to keep painting when this
 * file itself was not loaded from the fork.
 *
 * Returns false when it has started a replacement load and the caller should
 * not mount the app.
 */
export function ensureForkBoot(
  scriptUrl: string | undefined,
  doc: Document = document,
  store: BootStore = localStorage
): boolean {
  purgeForeignBoot(store);
  try {
    purgeForeignBoot(sessionStorage);
  } catch {
    // Private mode can refuse sessionStorage. The bookmarklet already purged.
  }
  const stamped = window.__AUTOLL_BASE__;
  const stampOk =
    !stamped || stamped === FORK_BASE || stamped === `${FORK_BASE}`;
  if (stampOk && bundleMatchesFork(scriptUrl)) return true;
  const v = Date.now();
  doc.open();
  doc.write(
    `<!doctype html><meta charset=utf-8><meta name=autoll-base content="${FORK_BASE}"><body>`
  );
  const script = doc.createElement('script');
  script.type = 'module';
  script.src = `${FORK_BASE}bg1.js?v=${v}`;
  doc.head.appendChild(script);
  doc.close();
  return false;
}
