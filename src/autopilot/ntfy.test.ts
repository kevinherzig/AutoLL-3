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
    onerror: (() => void) | null = null;
    set src(value: string) {
      urls.push(value);
    }
  }

  beforeEach(() => {
    urls.length = 0;
    resetNtfyForTests();
    globalThis.Image = FakeImage as unknown as typeof Image;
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
});
