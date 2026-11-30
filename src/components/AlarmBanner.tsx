import { useSyncExternalStore } from 'react';

import { alarmBannerState, stopAlarm, subscribeAlarm } from '@/autopilot/alert';

/**
 * The on-screen stop for a tone that is playing.
 *
 * A continuous alarm does not end by itself. A one-shot can still be cut
 * off here, which is the point of a banner you can see without hearing it.
 */
export default function AlarmBanner() {
  const alarm = useSyncExternalStore(subscribeAlarm, alarmBannerState);
  if (!alarm) return null;
  return (
    <div
      role="alertdialog"
      aria-label="Alarm"
      className="fixed inset-x-3 top-3 z-[80] rounded-lg bg-red-700 p-4 text-white shadow-lg"
    >
      <p className="text-xl font-black leading-tight">{alarm.title}</p>
      {alarm.body && <p className="mt-1 text-sm">{alarm.body}</p>}
      <p className="mt-1 text-sm">
        {alarm.continuous
          ? 'The tone keeps going until you stop it.'
          : 'The tone plays once. Stop cuts it off.'}
      </p>
      <button
        type="button"
        className="mt-3 w-full rounded-md bg-white py-3 text-lg font-black text-red-800"
        onClick={stopAlarm}
      >
        Stop
      </button>
    </div>
  );
}
