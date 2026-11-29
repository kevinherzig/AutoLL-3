import { createRequire } from 'node:module';

import { APP_SLUG } from './appIdentity';
import { FORK_BASE, isForeignBoot, purgeForeignBoot } from './bootOrigin';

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

  it('loads this fork and closes the document it opens', () => {
    expect(call).toContain(`u='${FORK_BASE}'`);
    expect(call).toContain("u+'bg1.js?v='");
    expect(call).toContain("u+'bg1.css?v='");
    expect(call).toContain('d.close()');
    expect(call).toContain('mbs1234\\.github\\.io');
    expect(call).not.toContain('</script>');
  });

  it('is the function the setup page invokes', () => {
    expect(bookmarkletBody(FORK_BASE).trim().endsWith('})')).toBe(true);
    expect(call.endsWith('()')).toBe(true);
  });
});
