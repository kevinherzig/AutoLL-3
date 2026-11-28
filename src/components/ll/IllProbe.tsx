import { use, useState } from 'react';

import { LightningLane } from '@/api/itinerary';
import { createBackup, shareBackup } from '@/autopilot/backup';
import {
  IllProbeRecord,
  PROBE_CONFIRM,
  loadProbes,
  runIllProbe,
} from '@/autopilot/illProbe';
import { lastPushback } from '@/autopilot/pushback';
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
  const ask = async () => {
    setConfirming(false);
    setBusy(true);
    setNote(undefined);
    try {
      const result = await runIllProbe({
        booking,
        nextAvailable,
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
      <Button type="small" disabled={busy} onClick={() => setConfirming(true)}>
        Probe change offer
      </Button>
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
