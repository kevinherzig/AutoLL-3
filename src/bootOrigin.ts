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
    /** How many times this tab has replaced an upstream boot. Capped. */
    __AUTOLL_UPSTREAM_RELOADS?: number;
  }
}

/**
 * The upstream build Kevin still had on the first bookmarklet tap.
 *
 * Its menu footer is `AutoLL-3 · 4d756f2`. This fork's footer is `AutoLL-3K`
 * plus its own revision, so the bare name and that revision identify the
 * other bundle.
 */
export const UPSTREAM_BOOT_REV = '4d756f2';

export function isUpstreamBuildLabel(label: string): boolean {
  if (label.includes(UPSTREAM_BOOT_REV)) return true;
  return /Build:\s*AutoLL-3(?!K)\b/.test(label);
}

/** Upstream's `applyAppIdentity` titles the tab `AutoLL-3` with no K. */
export function isUpstreamDocument(doc: Document = document): boolean {
  if (doc.title === 'AutoLL-3') return true;
  const label =
    doc.querySelector('[aria-label^="Build:"]')?.getAttribute('aria-label') ??
    '';
  return isUpstreamBuildLabel(label);
}

/**
 * `document.close()` finishes whatever `document.open()` left running.
 *
 * Upstream's autoloader on `/vas/` opens a document and injects
 * mbs1234.github.io bg1.js, and that bundle's `main` closes the stream.
 * Closing it from here puts that half-written page back. These methods
 * become no-ops so a late upstream script cannot do that.
 */
export function silenceDocumentWrite(doc: Document = document): void {
  const open = (() => doc) as Document['open'];
  try {
    doc.open = open;
    doc.write = () => {};
    doc.writeln = () => {};
    doc.close = () => {};
  } catch {
    // A locked document keeps the methods. The bookmarklet already tried.
  }
}

/** Replace the page in place. `document.open` blanks iPhone Safari. */
export function replaceDocumentWithFork(doc: Document = document): void {
  const html = doc.documentElement;
  while (html.firstChild) html.removeChild(html.firstChild);
  const head = doc.createElement('head');
  const body = doc.createElement('body');
  html.appendChild(head);
  html.appendChild(body);
  const v = Date.now();
  head.innerHTML =
    `<meta charset="utf-8">` +
    `<meta name="autoll-base" content="${FORK_BASE}">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">` +
    `<link rel="stylesheet" href="${FORK_BASE}bg1.css?v=${v}">`;
  const note = doc.createElement('p');
  note.id = 'autoll-boot';
  note.textContent = 'Loading AutoLL-3K…';
  body.appendChild(note);
  const script = doc.createElement('script');
  script.type = 'module';
  script.src = `${FORK_BASE}bg1.js?v=${v}`;
  head.appendChild(script);
}

/**
 * How long to watch for the upstream bundle painting over this one.
 *
 * The race is the first moments after the bookmarklet runs. Watching the
 * whole document for attributes and text after that records every Autopilot
 * poll, and WebKit keeps those records for the life of the tab. A long run
 * then delivers taps twice: the control opens, and the late click closes it.
 */
export const UPSTREAM_WATCH_MS = 15_000;

/**
 * If the upstream bundle painted this document, wipe it and load the fork.
 *
 * Returns true when a fork reload has been started. The caller must not paint
 * over that. One replacement per tab. The watch is child-list only and stops
 * after `UPSTREAM_WATCH_MS`, so a day of polling does not keep an observer on
 * every text change.
 */
export function watchForUpstreamBuild(doc: Document = document): boolean {
  const replace = () => {
    if ((window.__AUTOLL_UPSTREAM_RELOADS ?? 0) >= 1) return false;
    if (!isUpstreamDocument(doc)) return false;
    window.__AUTOLL_UPSTREAM_RELOADS = 1;
    silenceDocumentWrite(doc);
    replaceDocumentWithFork(doc);
    return true;
  };
  if (replace()) return true;
  const root = doc.documentElement;
  if (!root) return false;
  const watch: {
    observer?: MutationObserver;
    timer?: ReturnType<typeof setTimeout>;
  } = {};
  const stop = () => {
    watch.observer?.disconnect();
    watch.observer = undefined;
    clearTimeout(watch.timer);
  };
  watch.observer = new MutationObserver(() => {
    if (replace()) stop();
  });
  watch.timer = setTimeout(stop, UPSTREAM_WATCH_MS);
  watch.observer.observe(root, { childList: true, subtree: true });
  return false;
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
  silenceDocumentWrite(doc);
  const stamped = window.__AUTOLL_BASE__;
  const stampOk =
    !stamped || stamped === FORK_BASE || stamped === `${FORK_BASE}`;
  if (stampOk && bundleMatchesFork(scriptUrl)) return true;
  replaceDocumentWithFork(doc);
  return false;
}
