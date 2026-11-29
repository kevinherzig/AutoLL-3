import kvdb from '@/kvdb';
import { storageKey } from '@/storageNamespace';

/** Loud patterns, plus the old soft chime. */
export type AlarmTone =
  | 'siren'
  | 'klaxon'
  | 'beep'
  | 'rising'
  | 'bell'
  | 'chime';

/** What a find is allowed to use. `auto` becomes Both once a topic exists. */
export type AlertChannel = 'tone' | 'ntfy' | 'both' | 'auto';

export interface AlertPrefs {
  tone: AlarmTone;
  /** When on, the tone loops until Stop. When off, it plays once. */
  continuous: boolean;
  channel: AlertChannel;
  /** ntfy topic. Empty means phone alerts are not set up. */
  ntfyTopic: string;
  /** Tone and ntfy when a booked Lightning Lane is moved to a new time. */
  onModify: boolean;
  /** Tone and ntfy when a watched Single Pass goes from unavailable to available. */
  onSingle: boolean;
  /** Tone and ntfy when a booked Single Pass has a better return time. */
  onBetter: boolean;
}

export const ALERT_PREFS_KEY = storageKey('alerts');

export const ALARM_TONES: { id: AlarmTone; label: string }[] = [
  { id: 'siren', label: 'Siren' },
  { id: 'klaxon', label: 'Klaxon' },
  { id: 'beep', label: 'Rapid beep' },
  { id: 'rising', label: 'Rising alarm' },
  { id: 'bell', label: 'Bell' },
  { id: 'chime', label: 'Chime' },
];

export const DEFAULT_ALERT_PREFS: AlertPrefs = {
  tone: 'siren',
  continuous: false,
  channel: 'auto',
  ntfyTopic: '',
  onModify: true,
  onSingle: true,
  onBetter: true,
};

const TONES = new Set<string>(ALARM_TONES.map(tone => tone.id));

/** ntfy topic names are short and have no spaces. */
export function validNtfyTopic(topic: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(topic);
}

/**
 * A private topic. `autoll3k-` plus 22 letters, inside ntfy's 64-character limit.
 */
export function generateNtfyTopic(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(22);
  crypto.getRandomValues(bytes);
  let body = '';
  for (const byte of bytes) body += alphabet[byte % alphabet.length];
  return `autoll3k-${body}`;
}

function alertRecord(stored: unknown): Partial<AlertPrefs> | undefined {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return;
  return stored as Partial<AlertPrefs>;
}

export function loadAlertPrefs(): AlertPrefs {
  try {
    const stored = alertRecord(kvdb.get<unknown>(ALERT_PREFS_KEY));
    const tone =
      stored?.tone && TONES.has(stored.tone)
        ? stored.tone
        : DEFAULT_ALERT_PREFS.tone;
    const channel = (['tone', 'ntfy', 'both', 'auto'] as const).includes(
      stored?.channel as AlertChannel
    )
      ? (stored!.channel as AlertChannel)
      : 'auto';
    const ntfyTopic =
      typeof stored?.ntfyTopic === 'string' && validNtfyTopic(stored.ntfyTopic)
        ? stored.ntfyTopic
        : '';
    return {
      tone,
      continuous: stored?.continuous === true,
      channel,
      ntfyTopic,
      // Missing means on. A phone that saved alerts before these switches
      // existed keeps hearing the two events.
      onModify: stored?.onModify !== false,
      onSingle: stored?.onSingle !== false,
      onBetter: stored?.onBetter !== false,
    };
  } catch {
    return { ...DEFAULT_ALERT_PREFS };
  }
}

export function saveAlertPrefs(prefs: AlertPrefs): void {
  kvdb.set(ALERT_PREFS_KEY, prefs);
}

/**
 * Tone only, ntfy only, or both.
 *
 * With no topic there is nowhere to push, so the tone plays. Once a topic
 * exists and the choice is still `auto`, both are used.
 */
export function resolvedChannel(prefs: AlertPrefs): 'tone' | 'ntfy' | 'both' {
  const canPush = validNtfyTopic(prefs.ntfyTopic);
  if (!canPush) return 'tone';
  if (
    prefs.channel === 'tone' ||
    prefs.channel === 'ntfy' ||
    prefs.channel === 'both'
  ) {
    return prefs.channel;
  }
  return 'both';
}
