import { LightningLane } from '@/api/itinerary';
import { MOD_OFFER_PATH, ProbeHttpResult } from '@/api/ll';
import { ParkTime } from '@/datetime';
import { parseRetryAfter } from '@/fetch';
import kvdb from '@/kvdb';
import { storageKey } from '@/storageNamespace';

import {
  type LastPushback,
  noteRefusal,
  noteThrottle,
  recentPushback,
} from './pushback';

export const PROBE_GAP_MS = 30_000;
export const PROBE_LIMIT = 5;
export const PROBE_CONFIRM =
  'This only asks Disney for an offer; nothing will be changed.';
const PROBE_KEY = storageKey('ill.probes');
const MAX_BODY = 100_000;

/**
 * Paths a probe must never request. The sender hardcodes the offer path;
 * these are what the tests and the runner refuse.
 */
export const PROBE_FORBIDDEN = [
  '/ea-vas/planning/api/v1/experiences/mod/entitlements/book',
  '/ea-vas/planning/api/v1/experiences/entitlements/book',
  '/ea-vas/planning/api/v1/experiences/mod/offerset/times/fulfill',
];

export interface ModifyOfferRequest {
  body: Record<string, unknown>;
  /**
   * Multi Pass sends `flex.nextAvailableTime`. A Single LL has no flex time,
   * so this probe sends the tipboard's `individual.nextAvailableTime`, or
   * `08:00:00` when that is missing. `offerType` is not part of this request.
   */
  targetedTimeSource: 'individual.nextAvailableTime' | 'fallback-08:00';
}

/** The modify-offer body, for this entitlement's ride, park, and day. */
export function modifyOfferRequest(
  booking: LightningLane,
  nextAvailable?: ParkTime
): ModifyOfferRequest {
  const targetedTimeSource = nextAvailable
    ? 'individual.nextAvailableTime'
    : 'fallback-08:00';
  return {
    targetedTimeSource,
    body: {
      date: booking.start.date,
      parkId: booking.park.id,
      guestIds: booking.guests.map(guest => guest.id),
      targetedTime: nextAvailable ? String(nextAvailable) : '08:00:00',
      ignoredBookedExperienceIds: null,
      experienceId: booking.facilityId,
      originalExperienceId: booking.experience?.id ?? booking.facilityId,
      originalEntitlementIds: booking.guests.map(guest => guest.entitlementId),
    },
  };
}

export interface IllProbeRecord {
  at: string;
  path: string;
  name: string;
  targetedTimeSource: ModifyOfferRequest['targetedTimeSource'];
  request: Record<string, unknown>;
  status: number;
  headers: Record<string, string>;
  /** Raw response text, with secrets replaced and nothing else removed. */
  body: string;
  truncated?: boolean;
  error?: string;
}

const SECRET_KEYS = new Set([
  'guestid',
  'guestids',
  'entitlementid',
  'entitlementids',
  'originalentitlementids',
  'orderid',
  'orderitemid',
  'externalidentifier',
  'accesstoken',
  'authorization',
  'swid',
  'token',
  'password',
  'x-user-id',
  'x-acf-sensor-data',
]);

/**
 * Replace guest ids, entitlement ids, order ids, and tokens with placeholders.
 *
 * Keys stay. Only the secret values change, so the shape of the JSON is the
 * shape Disney sent.
 */
export function redactProbe<T>(value: T, secrets: Map<string, string>): T {
  return redact(value, secrets) as T;
}

function applySecrets(text: string, secrets: Map<string, string>): string {
  return redactRaw(text, secrets);
}

function redact(value: unknown, secrets: Map<string, string>): unknown {
  if (typeof value === 'string') return applySecrets(value, secrets);
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => redact(item, secrets));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (
      key.toLowerCase() === 'externalidentifier' &&
      item &&
      typeof item === 'object'
    ) {
      out[key] = { id: 'external-id', idType: 'redacted' };
    } else if (SECRET_KEYS.has(key.toLowerCase())) {
      out[key] = placeholder(key, item, secrets);
    } else {
      out[key] = redact(item, secrets);
    }
  }
  return out;
}

function placeholder(
  key: string,
  value: unknown,
  secrets: Map<string, string>
): unknown {
  const lower = key.toLowerCase();
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      typeof item === 'string'
        ? secretLabel(lower, index, item, secrets)
        : redact(item, secrets)
    );
  }
  if (value && typeof value === 'object') return redact(value, secrets);
  if (typeof value === 'string') return secretLabel(lower, 0, value, secrets);
  return 'redacted';
}

function secretLabel(
  key: string,
  index: number,
  value: string,
  secrets: Map<string, string>
): string {
  const known = secrets.get(value);
  if (known) return known;
  const label = labelFor(key, index);
  if (value.length >= 4) secrets.set(value, label);
  return label;
}

function labelFor(key: string, index: number): string {
  const n = index + 1;
  if (key.includes('entitlement')) return `entitlement-${n}`;
  if (key.includes('guest')) return `guest-${n}`;
  if (key.includes('orderitem')) return `order-item-${n}`;
  if (key.includes('order')) return `order-${n}`;
  if (key.includes('external')) return `external-id-${n}`;
  if (key.includes('swid')) return 'swid';
  return 'redacted';
}

/** Replace known secret strings in raw text. The rest of the text stays. */
export function redactRaw(text: string, secrets: Map<string, string>): string {
  const pairs = [...secrets.entries()].sort(
    (a, b) => b[0].length - a[0].length
  );
  let out = text;
  for (const [secret, label] of pairs) {
    if (secret.length < 4) continue;
    out = out.split(secret).join(label);
  }
  out = out.replace(
    /("(?:guestId|entitlementId|orderId|orderItemId|accessToken|authorization|swid|token)"\s*:\s*")(?:\\.|[^"\\])*(")/gi,
    '$1redacted$2'
  );
  return out.replace(
    /("(?:guestIds|entitlementIds|originalEntitlementIds)"\s*:\s*\[)[^\]]*(\])/gi,
    '$1"redacted"$2'
  );
}

export function probeSecrets(
  booking: LightningLane,
  extra: string[] = []
): Map<string, string> {
  const secrets = new Map<string, string>();
  booking.guests.forEach((guest, index) => {
    const n = index + 1;
    if (guest.id) secrets.set(guest.id, `guest-${n}`);
    if (guest.entitlementId) {
      secrets.set(guest.entitlementId, `entitlement-${n}`);
    }
  });
  extra.forEach(value => {
    if (value && value.length >= 4 && !secrets.has(value)) {
      secrets.set(value, 'redacted');
    }
  });
  return secrets;
}

export function loadProbes(): IllProbeRecord[] {
  const stored = kvdb.get<unknown>(PROBE_KEY);
  if (!Array.isArray(stored)) return [];
  return stored.filter(isProbe).slice(0, PROBE_LIMIT);
}

export function saveProbe(record: IllProbeRecord): IllProbeRecord[] {
  const next = [record, ...loadProbes()].slice(0, PROBE_LIMIT);
  kvdb.set(PROBE_KEY, next);
  return next;
}

function isProbe(value: unknown): value is IllProbeRecord {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as IllProbeRecord).at === 'string' &&
    typeof (value as IllProbeRecord).body === 'string'
  );
}

/** Why a probe must not be sent, or nothing when it may. */
export function probeBlocked(
  now: number,
  lastAt: number | undefined,
  pushback: LastPushback | undefined
): string | undefined {
  const recent = recentPushback(pushback, now);
  if (recent?.kind === 'refused') {
    return 'Disney refused a request, so this probe waits.';
  }
  if (
    recent?.kind === 'throttled' &&
    recent.until !== undefined &&
    recent.until > now
  ) {
    return 'Disney asked to slow down, so this probe waits.';
  }
  if (lastAt !== undefined && now - lastAt < PROBE_GAP_MS) {
    const left = Math.ceil((PROBE_GAP_MS - (now - lastAt)) / 1000);
    return `Wait ${left}s before asking Disney again.`;
  }
  return undefined;
}

export function noteProbePushback(
  status: number,
  headers: Record<string, string>
): void {
  if (status === 403) {
    noteRefusal();
    return;
  }
  if (status !== 429) return;
  const retry = parseRetryAfter(headers['retry-after']);
  noteThrottle(retry);
}

export interface ProbeSender {
  (data: unknown): Promise<ProbeHttpResult>;
}

/**
 * Send one modify-offer probe and keep a redacted copy.
 *
 * `send` is the client's `probeChangeOffer`. This function does not know any
 * other endpoint.
 */
export async function runIllProbe(options: {
  booking: LightningLane;
  nextAvailable?: ParkTime;
  send: ProbeSender;
  secrets?: string[];
  now?: number;
  pushback?: LastPushback;
}): Promise<{ record?: IllProbeRecord; blocked?: string }> {
  const now = options.now ?? Date.now();
  const previous = loadProbes()[0];
  const blocked = probeBlocked(
    now,
    previous ? Date.parse(previous.at) : undefined,
    options.pushback
  );
  if (blocked) return { blocked };
  const { body, targetedTimeSource } = modifyOfferRequest(
    options.booking,
    options.nextAvailable
  );
  const secrets = probeSecrets(options.booking, options.secrets);
  let result: ProbeHttpResult;
  try {
    result = await options.send(body);
  } catch (error) {
    const record: IllProbeRecord = {
      at: new Date(now).toISOString(),
      path: MOD_OFFER_PATH,
      name: options.booking.name,
      targetedTimeSource,
      request: redactProbe(body, secrets),
      status: 0,
      headers: {},
      body: '',
      error: error instanceof Error ? error.message : 'Probe failed',
    };
    saveProbe(record);
    return { record };
  }
  noteProbePushback(result.status, result.headers);
  const raw =
    result.body.length > MAX_BODY
      ? result.body.slice(0, MAX_BODY)
      : result.body;
  const record: IllProbeRecord = {
    at: new Date(now).toISOString(),
    path: MOD_OFFER_PATH,
    name: options.booking.name,
    targetedTimeSource,
    request: redactProbe(body, secrets),
    status: result.status,
    headers: redactProbe(result.headers, secrets),
    body: redactRaw(raw, secrets),
    ...(result.body.length > MAX_BODY ? { truncated: true } : {}),
  };
  saveProbe(record);
  return { record };
}
