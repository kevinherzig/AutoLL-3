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

/**
 * Fire-and-forget push. Returns the URL when one was started, or undefined
 * when this message was sent moments ago.
 */
export function publishNtfy(
  topic: string,
  fields: NtfyMessage,
  onError?: () => void
): string | undefined {
  const key = `${topic}\n${fields.title}\n${fields.message}`;
  const now = fields.now ?? Date.now();
  const previous = sentAt.get(key);
  if (previous !== undefined && now - previous < NTFY_DEBOUNCE_MS) return;
  sentAt.set(key, now);
  const url = ntfyPublishUrl(topic, { ...fields, now });
  try {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    if (onError) img.onerror = () => onError();
    img.src = url;
  } catch (error) {
    console.error(error);
    onError?.();
  }
  return url;
}

/** Where a watch tap should land: Disney's site, not a guest page. */
export function ntfyClickUrl(): string {
  return DISNEY_APP_URL;
}
