import { DISNEY_APP_URL } from '@/autopilot/ill';

import {
  NTFY_DEBOUNCE_MS,
  ntfyPublishUrl,
  publishNtfy,
  resetNtfyForTests,
} from './ntfy';

describe('ntfyPublishUrl()', () => {
  it('uses the documented GET publish parameters and a cache-buster', () => {
    const url = new URL(
      ntfyPublishUrl('autoll3k-exampletopic000000', {
        title: 'Booked Space Mountain',
        message: 'Return time 4:10 PM',
        click: DISNEY_APP_URL,
        now: 1000,
      })
    );
    expect(url.origin).toBe('https://ntfy.sh');
    expect(url.pathname).toBe('/autoll3k-exampletopic000000/publish');
    expect(url.searchParams.get('title')).toBe('Booked Space Mountain');
    expect(url.searchParams.get('message')).toBe('Return time 4:10 PM');
    expect(url.searchParams.get('priority')).toBe('5');
    expect(url.searchParams.get('tags')).toBe('rotating_light');
    expect(url.searchParams.get('click')).toBe(DISNEY_APP_URL);
    expect(url.searchParams.get('c')).toBe('1000');
    expect(url.toString()).not.toMatch(/guest|swid|token|entitlement/i);
  });
});

describe('publishNtfy()', () => {
  const urls: string[] = [];
  class FakeImage {
    referrerPolicy = '';
    /** A non-image body makes the browser call this. It is not a CSP block. */
    onerror: (() => void) | null = null;
    addEventListener(): void {}
    set src(value: string) {
      urls.push(value);
      this.onerror?.();
    }
  }

  const RealImage = globalThis.Image;

  beforeEach(() => {
    urls.length = 0;
    resetNtfyForTests();
    globalThis.Image = FakeImage as unknown as typeof Image;
  });

  afterEach(() => {
    globalThis.Image = RealImage;
    jest.useRealTimers();
  });

  it('starts an image request and skips a repeat of the same alert', () => {
    const topic = 'autoll3k-exampletopic000000';
    const first = publishNtfy(topic, {
      title: 'Booked Space Mountain',
      message: 'Return time 4:10 PM',
      now: 5_000,
    });
    const repeat = publishNtfy(topic, {
      title: 'Booked Space Mountain',
      message: 'Return time 4:10 PM',
      now: 5_000 + NTFY_DEBOUNCE_MS - 1,
    });
    const later = publishNtfy(topic, {
      title: 'Booked Space Mountain',
      message: 'Return time 4:20 PM',
      now: 5_000 + NTFY_DEBOUNCE_MS,
    });
    expect(first).toBe(urls[0]);
    expect(repeat).toBeUndefined();
    expect(later).toBe(urls[1]);
    expect(urls).toHaveLength(2);
  });

  it('says sent when the response is not an image', () => {
    jest.useFakeTimers();
    const results: string[] = [];
    publishNtfy(
      'autoll3k-exampletopic000000',
      { title: 'AutoLL-3K', message: 'Test', now: 9_000 },
      result => results.push(result)
    );
    jest.runAllTimers();
    expect(results).toEqual(['sent']);
    jest.useRealTimers();
  });

  it('says blocked only for a security policy violation naming ntfy.sh', () => {
    jest.useFakeTimers();
    const results: string[] = [];
    publishNtfy(
      'autoll3k-exampletopic000000',
      { title: 'AutoLL-3K', message: 'Test', now: 20_000 },
      result => results.push(result)
    );
    document.dispatchEvent(
      Object.assign(new Event('securitypolicyviolation'), {
        blockedURI: 'https://example.com/pixel',
      })
    );
    document.dispatchEvent(
      Object.assign(new Event('securitypolicyviolation'), {
        blockedURI: 'https://ntfy.sh/autoll3k-exampletopic000000/publish',
      })
    );
    jest.runAllTimers();
    expect(results).toEqual(['blocked']);
    jest.useRealTimers();
  });
});
