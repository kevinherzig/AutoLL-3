import { DISNEY_APP_URL } from '@/autopilot/ill';

/** How long the same ride alert waits before another phone push. */
export const NTFY_DEBOUNCE_MS = 8_000;

const sentAt = new Map<string, number>();

export interface NtfyMessage {
  title: string;
  message: string;
  /** Opened when the notification is tapped. Ride names only; no guest data. */
  click?: string;
  now?: number;
}

/**
 * ntfy GET publish. Query names are the documented ones: `title`, `message`,
 * `priority`, `tags`, `click`. `c` is only a cache-buster; ntfy ignores it.
 *
 * An image request is what a park page will allow. `fetch` to ntfy.sh is not
 * on Disney's connect-src list. An `<img>` is, when img-src is `*`.
 */
export function ntfyPublishUrl(topic: string, fields: NtfyMessage): string {
  const params = new URLSearchParams({
    title: fields.title,
    message: fields.message,
    priority: '5',
    tags: 'rotating_light',
    c: String(fields.now ?? Date.now()),
  });
  if (fields.click) params.set('click', fields.click);
  return `https://ntfy.sh/${encodeURIComponent(topic)}/publish?${params}`;
}

export function resetNtfyForTests(): void {
  sentAt.clear();
}

export type NtfyDelivery = 'sent' | 'blocked';

function blockedNtfy(event: Event): boolean {
  const blocked = (event as { blockedURI?: string }).blockedURI ?? '';
  return blocked.includes('ntfy.sh');
}

/**
 * Fire-and-forget push. Returns the URL when one was started.
 *
 * The response is JSON, not an image, so the browser fires `error` on the
 * element even when ntfy accepted the alert. That is not a block. The only
 * failure this reports is a `securitypolicyviolation` whose `blockedURI`
 * names ntfy.sh while the request is going out.
 */
export function publishNtfy(
  topic: string,
  fields: NtfyMessage,
  onResult?: (result: NtfyDelivery) => void
): string | undefined {
  const key = `${topic}\n${fields.title}\n${fields.message}`;
  const now = fields.now ?? Date.now();
  const previous = sentAt.get(key);
  if (previous !== undefined && now - previous < NTFY_DEBOUNCE_MS) return;
  sentAt.set(key, now);
  const url = ntfyPublishUrl(topic, { ...fields, now });
  let done = false;
  const stop = () => {
    document.removeEventListener('securitypolicyviolation', onViolation);
  };
  const finish = (result: NtfyDelivery) => {
    if (done) return;
    done = true;
    stop();
    onResult?.(result);
  };
  const onViolation = (event: Event) => {
    if (blockedNtfy(event)) finish('blocked');
  };
  document.addEventListener('securitypolicyviolation', onViolation);
  try {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.addEventListener?.('securitypolicyviolation', onViolation);
    img.src = url;
  } catch (error) {
    console.error(error);
    finish('blocked');
    return url;
  }
  const timer = setTimeout(() => finish('sent'), 0);
  (timer as unknown as { unref?: () => void }).unref?.();
  return url;
}

/** Where a watch tap should land: Disney's site, not a guest page. */
export function ntfyClickUrl(): string {
  return DISNEY_APP_URL;
}
