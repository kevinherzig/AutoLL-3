import { createRequire } from 'node:module';

import { APP_SLUG } from './appIdentity';
import {
  FORK_BASE,
  UPSTREAM_BOOT_REV,
  UPSTREAM_WATCH_MS,
  ensureForkBoot,
  isForeignBoot,
  isUpstreamBuildLabel,
  isUpstreamDocument,
  purgeForeignBoot,
  watchForUpstreamBuild,
} from './bootOrigin';

const { bookmarkletBody, bookmarkletCall } = createRequire(__filename)(
  '../scripts/bookmarklet-body.cjs'
) as {
  bookmarkletBody: (origin: string) => string;
  bookmarkletCall: (origin: string) => string;
};

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    get length() {
      return Object.keys(data).length;
    },
    key(index: number) {
      return Object.keys(data)[index] ?? null;
    },
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key)
        ? data[key]!
        : null;
    },
    removeItem(key: string) {
      delete data[key];
    },
    snapshot: () => ({ ...data }),
  };
}

describe('purgeForeignBoot()', () => {
  it('drops an upstream base and keeps this fork’s party data', () => {
    const store = memoryStore({
      'bg1.base': 'https://mbs1234.github.io/AutoLL-3/',
      'autoll2.boot': 'https://joelface.github.io/bg1/',
      [`${APP_SLUG}.park`]: '"80007823"',
      [`${APP_SLUG}.boot`]: FORK_BASE,
    });
    expect(purgeForeignBoot(store).sort()).toEqual(
      ['autoll2.boot', 'bg1.base'].sort()
    );
    expect(store.snapshot()).toEqual({
      [`${APP_SLUG}.park`]: '"80007823"',
      [`${APP_SLUG}.boot`]: FORK_BASE,
    });
  });

  it('does not treat a plain note as a boot record', () => {
    expect(
      isForeignBoot(`${APP_SLUG}.note`, 'see github.io/bg1 for the license')
    ).toBe(false);
  });
});

describe('bookmarklet', () => {
  const call = bookmarkletCall(FORK_BASE);

  it('rebuilds the page and loads this fork without opening the document', () => {
    expect(call).toContain(`u='${FORK_BASE}'`);
    expect(call).toContain("u+'bg1.js?v='");
    expect(call).toContain("u+'bg1.css?v='");
    expect(call).toContain('removeChild');
    expect(call).toContain('indexedDB');
    expect(call).toContain(UPSTREAM_BOOT_REV);
    expect(call).toContain('mbs1234\\.github\\.io');
    expect(call).not.toContain('d.open()');
    expect(call).not.toContain('d.write(');
    expect(call).not.toContain('d.close()');
    expect(call).not.toContain('mbs1234.github.io');
    expect(call).toContain('viewport-fit=cover');
    expect(call).not.toContain('attributes:');
    expect(call).toContain('disconnect');
    expect(call).not.toContain('</script>');
    expect(() => new Function(call)).not.toThrow();
  });

  it('is the function the setup page invokes', () => {
    expect(bookmarkletBody(FORK_BASE).trim().endsWith('})')).toBe(true);
    expect(call.endsWith('()')).toBe(true);
  });
});

describe('upstream boot', () => {
  it('recognises the upstream footer and title', () => {
    expect(isUpstreamBuildLabel(`Build: AutoLL-3 ${UPSTREAM_BOOT_REV}`)).toBe(
      true
    );
    expect(isUpstreamBuildLabel('Build: AutoLL-3K abc1234')).toBe(false);
    const doc = document.implementation.createHTMLDocument('upstream');
    doc.title = 'AutoLL-3';
    expect(isUpstreamDocument(doc)).toBe(true);
    doc.title = 'AutoLL-3K';
    expect(isUpstreamDocument(doc)).toBe(false);
  });

  it('replaces a foreign bundle without document.open', () => {
    const doc = document.implementation.createHTMLDocument('upstream');
    const open = jest.spyOn(doc, 'open');
    const write = jest.spyOn(doc, 'write');
    const close = jest.spyOn(doc, 'close');
    expect(
      ensureForkBoot(
        'https://mbs1234.github.io/AutoLL-3/bg1.js',
        doc,
        memoryStore()
      )
    ).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(doc.querySelector('script')?.getAttribute('src')).toContain(
      `${FORK_BASE}bg1.js`
    );
  });

  it('watches child lists only, and stops after the boot window', () => {
    jest.useFakeTimers();
    const doc = document.implementation.createHTMLDocument('fork');
    doc.title = 'AutoLL-3K';
    const observe = jest.spyOn(MutationObserver.prototype, 'observe');
    const disconnect = jest.spyOn(MutationObserver.prototype, 'disconnect');
    try {
      expect(watchForUpstreamBuild(doc)).toBe(false);
      expect(observe).toHaveBeenCalledWith(doc.documentElement, {
        childList: true,
        subtree: true,
      });
      jest.advanceTimersByTime(UPSTREAM_WATCH_MS);
      expect(disconnect).toHaveBeenCalled();
    } finally {
      observe.mockRestore();
      disconnect.mockRestore();
      jest.useRealTimers();
    }
  });
});
