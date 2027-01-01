import { use, useState } from 'react';

import { LightningLane } from '@/api/itinerary';
import { createBackup, shareBackup } from '@/autopilot/backup';
import {
  IllProbeRecord,
  PROBE_CONFIRM,
  ProbeOfferType,
  isLaterParkTime,
  loadProbes,
  probeTargetTime,
  runIllProbe,
} from '@/autopilot/illProbe';
import { lastPushback } from '@/autopilot/pushback';
import { syncedParkTime } from '@/autopilot/schedule';
import Button from '@/components/Button';
import ClientsContext from '@/contexts/ClientsContext';
import { ParkTime } from '@/datetime';

/**
 * A manual look at Disney's change offer for one booked Single LL.
 *
 * The tap is the only thing that sends it, and the sender is
 * `probeChangeOffer`, which posts the modify-offer path and nothing else.
 */
export function IllProbeButton({
  booking,
  nextAvailable,
  onDone,
}: {
  booking: LightningLane;
  nextAvailable?: ParkTime;
  onDone: () => void;
}) {
  const { ll } = use(ClientsContext);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();
  const [custom, setCustom] = useState('');
  const [variant, setVariant] = useState<ProbeOfferType | ''>('');
  const parkNow = syncedParkTime();
  const chosen = probeTargetTime({
    now: parkNow,
    nextAvailable,
    bookedStart: booking.start.time,
  });
  const shown = custom || String(chosen.time).slice(0, 5);
  const ask = async () => {
    const now = syncedParkTime();
    const typed = custom ? ParkTime.from(custom) : undefined;
    if (typed && !isLaterParkTime(typed, now)) {
      setNote('That time is already past.');
      setConfirming(false);
      return;
    }
    setConfirming(false);
    setBusy(true);
    setNote(undefined);
    try {
      const result = await runIllProbe({
        booking,
        nextAvailable,
        parkNow: now,
        override: typed && !typed.equals(chosen.time) ? typed : undefined,
        offerType: variant || undefined,
        pushback: lastPushback(),
        send: data => ll.probeChangeOffer(data),
      });
      setNote(result.blocked ?? `Disney answered ${result.record?.status}.`);
      onDone();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Probe failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-xs text-gray-600">
          Offer time
          <input
            type="time"
            aria-label={`Offer time for ${booking.name}`}
            className="rounded-sm border border-gray-300 px-1 py-0.5"
            value={shown}
            onChange={event => setCustom(event.target.value)}
          />
        </label>
        <label className="flex items-center gap-1 text-xs text-gray-600">
          Offer type
          <select
            aria-label={`Offer type for ${booking.name}`}
            className="rounded-sm border border-gray-300 px-1 py-0.5"
            value={variant}
            onChange={event =>
              setVariant(event.target.value as ProbeOfferType | '')
            }
          >
            <option value="">none</option>
            <option value="INDIVIDUAL">INDIVIDUAL</option>
            <option value="FLEX">FLEX</option>
          </select>
        </label>
        <Button
          type="small"
          disabled={busy}
          onClick={() => setConfirming(true)}
        >
          Probe change offer
        </Button>
      </div>
      {confirming && (
        <div
          className="mt-2 rounded-sm bg-amber-50 p-2 text-xs text-amber-950"
          role="dialog"
          aria-label="Probe change offer"
        >
          <p>{PROBE_CONFIRM}</p>
          <div className="mt-2 flex gap-2">
            <Button type="small" disabled={busy} onClick={() => void ask()}>
              Ask Disney
            </Button>
            <Button type="small" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {note && <p className="mt-1 text-xs text-gray-600">{note}</p>}
    </div>
  );
}

export function IllProbeLog({ refresh }: { refresh: number }) {
  const probes = loadProbes();
  void refresh;
  if (probes.length === 0) return null;
  return (
    <div className="mt-3" aria-label="Change offer probes">
      <h4 className="text-sm font-semibold">Change offer probes</h4>
      <p className="text-xs text-gray-600">
        The last {probes.length} ask{probes.length === 1 ? '' : 's'}. Guest,
        order, and token values are placeholders. Nothing here was booked.
      </p>
      <ul className="mt-2 space-y-2">
        {probes.map(probe => (
          <li key={probe.at}>
            <ProbeCard probe={probe} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProbeCard({ probe }: { probe: IllProbeRecord }) {
  const [copied, setCopied] = useState(false);
  const text = JSON.stringify(probe, null, 2);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const save = () => {
    void shareBackup(createBackup());
  };
  return (
    <div className="rounded-sm border border-gray-200 p-2 text-xs">
      <p className="font-semibold">
        {probe.name} · HTTP {probe.status}
        {probe.error ? ` · ${probe.error}` : ''}
      </p>
      <p className="text-gray-600">
        {probe.path} · time from {probe.targetedTimeSource}
        {probe.offerType ? ` · offerType ${probe.offerType}` : ''}
        {probe.truncated ? ' · body shortened' : ''}
      </p>
      <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-sm bg-gray-50 p-2">
        {text}
      </pre>
      <div className="mt-2 flex gap-2">
        <Button type="small" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button type="small" onClick={save}>
          Save to Backup
        </Button>
      </div>
    </div>
  );
}
