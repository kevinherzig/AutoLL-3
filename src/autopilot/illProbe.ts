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

export type TargetedTimeSource =
  | 'tipboard-next'
  | 'booked-start'
  | 'now+30'
  | 'override';

/**
 * The planning request's offer type. The decompiled app's planning models
 * enumerate exactly these two; whether the modify-offer request accepts one
 * for a Single Pass entitlement is the question the probe exists to answer.
 * Left unset, the request carries no offerType at all, which is what every
 * probe sent before this existed.
 */
export type ProbeOfferType = 'INDIVIDUAL' | 'FLEX';

export interface ModifyOfferRequest {
  body: Record<string, unknown>;
  /**
   * Where `targetedTime` came from. A past time is never sent. Multi Pass
   * would use `flex.nextAvailableTime`; this uses the tipboard's individual
   * time, then the held return, then half an hour from now.
   */
  targetedTimeSource: TargetedTimeSource;
}

/** Later in the park day. Equal is not later. */
export function isLaterParkTime(time: ParkTime, now: ParkTime): boolean {
  return +time > +now;
}

/** Add 30 minutes, then move up to the next 5-minute mark. */
export function probeTimeFromNow(now: ParkTime): ParkTime {
  const plus = now.add({ minutes: 30 });
  const total = plus.hour * 3600 + plus.minute * 60 + plus.second;
  const step = 5 * 60;
  const rounded = total % step === 0 ? total : total + (step - (total % step));
  const wrapped = rounded % 86400;
  return new ParkTime(
    Math.floor(wrapped / 3600),
    Math.floor((wrapped % 3600) / 60),
    0
  );
}

/** The future time to ask for, and which rule produced it. */
export function probeTargetTime(input: {
  now: ParkTime;
  nextAvailable?: ParkTime;
  bookedStart?: ParkTime;
}): { time: ParkTime; source: Exclude<TargetedTimeSource, 'override'> } {
  if (input.nextAvailable && isLaterParkTime(input.nextAvailable, input.now)) {
    return { time: input.nextAvailable, source: 'tipboard-next' };
  }
  if (input.bookedStart && isLaterParkTime(input.bookedStart, input.now)) {
    return { time: input.bookedStart, source: 'booked-start' };
  }
  return { time: probeTimeFromNow(input.now), source: 'now+30' };
}

/** The modify-offer body, for this entitlement's ride, park, and day. */
export function modifyOfferRequest(
  booking: LightningLane,
  options: {
    now: ParkTime;
    nextAvailable?: ParkTime;
    /** A time typed next to the button. A past one is ignored. */
    override?: ParkTime;
    /** Sent only when set; unset leaves the body without an offerType. */
    offerType?: ProbeOfferType;
  }
): ModifyOfferRequest {
  const chosen = probeTargetTime({
    now: options.now,
    nextAvailable: options.nextAvailable,
    bookedStart: booking.start.time,
  });
  const picked =
    options.override && isLaterParkTime(options.override, options.now)
      ? { time: options.override, source: 'override' as const }
      : chosen;
  return {
    targetedTimeSource: picked.source,
    body: {
      date: booking.start.date,
      parkId: booking.park.id,
      guestIds: booking.guests.map(guest => guest.id),
      targetedTime: String(picked.time),
      ignoredBookedExperienceIds: null,
      experienceId: booking.facilityId,
      originalExperienceId: booking.experience?.id ?? booking.facilityId,
      originalEntitlementIds: booking.guests.map(guest => guest.entitlementId),
      ...(options.offerType ? { offerType: options.offerType } : {}),
    },
  };
}

export interface IllProbeRecord {
  at: string;
  path: string;
  name: string;
  targetedTimeSource: ModifyOfferRequest['targetedTimeSource'];
  /** The request's offer type, when the probe sent one. */
  offerType?: ProbeOfferType;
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
  /** Park time the offer is aimed at. A past override is not sent. */
  override?: ParkTime;
  /** Park-local now, used to refuse a past targeted time. */
  parkNow?: ParkTime;
  /**
   * The request's offer type. Unset leaves the request without one, which is
   * the control the first probes used; INDIVIDUAL is the hypothesis the
   * decompiled app's planning models point at.
   */
  offerType?: ProbeOfferType;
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
  const { body, targetedTimeSource } = modifyOfferRequest(options.booking, {
    now: options.parkNow ?? new ParkTime(0),
    nextAvailable: options.nextAvailable,
    override: options.override,
    offerType: options.offerType,
  });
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
      ...(options.offerType ? { offerType: options.offerType } : {}),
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
    ...(options.offerType ? { offerType: options.offerType } : {}),
    request: redactProbe(body, secrets),
    status: result.status,
    headers: redactProbe(result.headers, secrets),
    body: redactRaw(raw, secrets),
    ...(result.body.length > MAX_BODY ? { truncated: true } : {}),
  };
  saveProbe(record);
  return { record };
}
