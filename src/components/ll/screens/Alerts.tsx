import { useEffect, useState } from 'react';

import { previewTone, testAlarm } from '@/autopilot/alert';
import {
  ALARM_TONES,
  AlarmTone,
  AlertPrefs,
  generateNtfyTopic,
  loadAlertPrefs,
  resolvedChannel,
  saveAlertPrefs,
} from '@/autopilot/alertSettings';
import { publishNtfy } from '@/autopilot/ntfy';
import { copyToClipboard } from '@/clipboard';
import Button from '@/components/Button';
import Screen from '@/components/Screen';

export const ALERTS = 'Alerts';

/**
 * How a find reaches you: a tone on this phone, a ntfy notification on your
 * watch, or both.
 */
export default function Alerts() {
  const [prefs, setPrefs] = useState<AlertPrefs>(loadAlertPrefs);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const channel = resolvedChannel(prefs);
  const selected = prefs.channel === 'auto' ? channel : prefs.channel;
  const save = (next: AlertPrefs) => {
    saveAlertPrefs(next);
    setPrefs(next);
  };

  return (
    <Screen title={ALERTS}>
      <p>
        Pick the sound, whether it keeps going, and whether your watch is told.
        Ride name and return time are the only words that get sent.
      </p>
      <div className="mt-3 rounded-sm bg-amber-100 p-2 text-sm text-amber-900">
        On an iPhone, the silent switch mutes this page&apos;s sound. Flip it so
        the orange shows if you need to hear the alarm in the park. A ntfy
        notification still reaches the watch when the phone is muted.
      </div>

      <h2 className="mt-4 text-base font-bold">Tone</h2>
      <ul className="mt-2 divide-y divide-gray-200 border-y border-gray-200">
        {ALARM_TONES.map(tone => (
          <li
            key={tone.id}
            className="flex items-center justify-between gap-2 py-2"
          >
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="alarm-tone"
                checked={prefs.tone === tone.id}
                onChange={() => save({ ...prefs, tone: tone.id })}
              />
              {tone.label}
            </label>
            <Button type="small" onClick={() => void previewTone(tone.id)}>
              Preview
            </Button>
          </li>
        ))}
      </ul>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={prefs.continuous}
          onChange={() => save({ ...prefs, continuous: !prefs.continuous })}
        />
        Continuous tone
      </label>
      <p className="mt-1 text-sm text-gray-600">
        {prefs.continuous
          ? 'The tone repeats until you tap Stop.'
          : 'The tone plays once, for a few seconds.'}
      </p>
      <div className="mt-3">
        <Button
          onClick={() => {
            void testAlarm();
            setNote(`Played ${labelOf(prefs.tone)}.`);
          }}
        >
          Test alarm
        </Button>
      </div>

      <h2 className="mt-5 text-base font-bold">What triggers alerts</h2>
      <p className="mt-1 text-sm text-gray-600">
        The tone and ntfy fire only for these. An available Multi Pass does not.
      </p>
      <ul className="mt-2 space-y-2 text-sm">
        <li>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.onModify}
              onChange={() => save({ ...prefs, onModify: !prefs.onModify })}
            />
            A booked Lightning Lane is moved to a new time
          </label>
        </li>
        <li>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.onSingle}
              onChange={() => save({ ...prefs, onSingle: !prefs.onSingle })}
            />
            A watched Single Pass goes from unavailable to available
          </label>
        </li>
        <li>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.onBetter}
              onChange={() => save({ ...prefs, onBetter: !prefs.onBetter })}
            />
            A better time appears for a booked Single Pass
          </label>
        </li>
      </ul>

      <h2 className="mt-5 text-base font-bold">Phone and watch</h2>
      <fieldset className="mt-2 space-y-2 text-sm">
        <legend className="sr-only">Alert method</legend>
        {(
          [
            ['tone', 'Tone only'],
            ['ntfy', 'ntfy notification only'],
            ['both', 'Both'],
          ] as const
        ).map(([id, text]) => (
          <label key={id} className="flex items-center gap-2">
            <input
              type="radio"
              name="alert-channel"
              checked={selected === id}
              onChange={() => save({ ...prefs, channel: id })}
            />
            {text}
            {id === 'both' ? ' (default once ntfy is set up)' : ''}
          </label>
        ))}
      </fieldset>
      <div className="mt-3 text-sm">
        <label htmlFor="ntfy-topic">ntfy topic</label>
        <div className="mt-1 flex items-center gap-2">
          <input
            id="ntfy-topic"
            className="min-w-0 flex-1 rounded-sm border border-gray-400 px-2 py-1 font-mono text-sm"
            value={prefs.ntfyTopic}
            spellCheck={false}
            autoCapitalize="none"
            aria-label="ntfy topic"
            onChange={event =>
              save({ ...prefs, ntfyTopic: event.target.value.trim() })
            }
          />
          <Button
            type="small"
            onClick={() => {
              // Called from the tap, not from a sheet's outside-click handler,
              // so the deferred backdrop dismiss does not see this click.
              void copyToClipboard(prefs.ntfyTopic).then(ok => {
                if (ok) setCopied(true);
              });
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          type="small"
          onClick={() => {
            const ntfyTopic = generateNtfyTopic();
            save({
              ...prefs,
              ntfyTopic,
              channel: prefs.channel === 'tone' ? 'tone' : 'both',
            });
            setNote('New private topic. Subscribe to it in the ntfy app.');
          }}
        >
          Generate private topic
        </Button>
        <Button
          type="small"
          onClick={() => {
            if (!prefs.ntfyTopic) {
              setNote('Generate or paste a topic first.');
              return;
            }
            const url = publishNtfy(
              prefs.ntfyTopic,
              {
                title: 'AutoLL-3K',
                message: 'Test alert. If your watch showed this, you are set.',
              },
              result =>
                setNote(
                  result === 'blocked'
                    ? 'The park page blocked the alert. Use Send test alert again, or open ntfy and pull to refresh.'
                    : 'Sent, check your phone/watch'
                )
            );
            if (!url) {
              setNote('That test was just sent. Check your phone/watch.');
            }
          }}
        >
          Send test alert
        </Button>
      </div>
      {note && <p className="mt-2 text-sm font-semibold">{note}</p>}
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-700">
        <li>Install ntfy from the App Store.</li>
        <li>Subscribe to the topic above on ntfy.sh.</li>
        <li>Allow notifications, and turn on Time Sensitive.</li>
        <li>
          Apple Watch shows ntfy alerts when Watch app &gt; Notifications &gt;
          ntfy &gt; Mirror iPhone Alerts is on and the iPhone is locked.
        </li>
      </ol>
      <p className="mt-3 text-sm text-gray-600">
        Right now this sends{' '}
        {channel === 'tone'
          ? 'the tone only'
          : channel === 'ntfy'
            ? 'ntfy only'
            : 'the tone and ntfy'}
        .
      </p>
    </Screen>
  );
}

function labelOf(tone: AlarmTone): string {
  return ALARM_TONES.find(item => item.id === tone)?.label ?? tone;
}
