import { use, useSyncExternalStore } from 'react';

import { LLMP } from '@/api/itinerary';
import { heldSingleLL } from '@/autopilot/ill';
import {
  lastPushback,
  recentPushback,
  subscribePushback,
} from '@/autopilot/pushback';
import {
  pocketStatusLine,
  rideRows,
  statusListOrder,
} from '@/autopilot/rideStatus';
import { syncedParkTimeAt } from '@/autopilot/schedule';
import { modeText } from '@/autopilot/status';
import { WatchTarget } from '@/autopilot/watchlist';
import { Time } from '@/components/Time';
import { AutopilotState } from '@/contexts/AutopilotContext';
import BookingDateContext from '@/contexts/BookingDateContext';
import ParkContext from '@/contexts/ParkContext';
import PlansContext from '@/contexts/PlansContext';
import { ParkTime, formatDate, formatTime, parkDate } from '@/datetime';

/**
 * How many rides the pocket list will show before "+ N more".
 *
 * A compact row is about 50px, so twelve fit an iPhone above the footer.
 */
export const POCKET_RIDE_LIMIT = 12;

function phaseLabel(status: AutopilotState['status']): string {
  const words = modeText(status);
  if (
    status.refillWindow &&
    !status.target &&
    (status.mode === 'approach' || status.mode === 'idle')
  ) {
    return `${words} · refill`;
  }
  return words;
}

function latestCheck(times: Array<ParkTime | undefined>): ParkTime | undefined {
  return times.reduce<ParkTime | undefined>((best, time) => {
    if (!time) return best;
    if (!best || +time > +best) return time;
    return best;
  }, undefined);
}

/**
 * What the pocket screen can read at a glance: where, which rides, and
 * whether Disney has pushed back.
 *
 * Text only. The unlock target stays the one control on the glass.
 */
export default function PocketScan({
  autopilot,
  parkName,
  bookingDate,
  held = [],
  compact = false,
}: {
  autopilot: AutopilotState;
  parkName?: string;
  bookingDate?: string;
  held?: LLMP[];
  /** The parent already shouts Stopped or Off. Skip the big phase title. */
  compact?: boolean;
}) {
  const pushback = useSyncExternalStore(
    subscribePushback,
    lastPushback,
    lastPushback
  );
  const recent = recentPushback(pushback);
  const { plans } = use(PlansContext);
  const { park } = use(ParkContext);
  const { bookingDate: selectedDate } = use(BookingDateContext);
  const day = bookingDate ?? selectedDate;
  const targets = statusListOrder(autopilot.targetsHere);
  const rows = rideRows({
    targets,
    checks: autopilot.rideChecks,
    bookingLog: autopilot.bookingLog,
    lastSkip: autopilot.lastSkip,
    held: held.filter(
      booking => !bookingDate || parkDate(booking.start) === bookingDate
    ),
    bookedIllIds: new Set(
      heldSingleLL(plans, park.id, day).map(item => item.experienceId)
    ),
    nameOf: (target: WatchTarget) => target.name ?? target.experienceId,
  });
  const shown = rows.slice(0, POCKET_RIDE_LIMIT);
  const hidden = rows.length - shown.length;
  const last = latestCheck(rows.map(row => row.at));
  const { status } = autopilot;
  let where = '';
  if (parkName) where = parkName;
  if (bookingDate) {
    try {
      const day = formatDate(bookingDate);
      where = where ? `${where} · ${day}` : day;
    } catch {
      // An unreadable date is left off rather than crashing the shield.
    }
  }

  return (
    <div className="w-full max-w-sm text-left" data-testid="pocket-scan">
      <div className="text-center">
        {!compact && (
          <div className="text-xl font-bold leading-none">
            {phaseLabel(status)}
          </div>
        )}
        {where && (
          <p className="mt-0.5 text-sm leading-tight text-gray-200">{where}</p>
        )}
        <p className="mt-0.5 text-sm leading-tight text-gray-300">
          {last ? (
            <>
              Last check <Time time={last} />
            </>
          ) : (
            'No check yet'
          )}
          {status.polls > 0 ? ` · ${status.polls} checks` : ''}
        </p>
      </div>
      {(status.mode === 'waiting' ||
        status.consecutiveFailures > 0 ||
        (recent && status.mode !== 'stopped')) && (
        <p className="mt-2 text-center text-sm font-semibold text-amber-200">
          {status.mode === 'waiting' && status.waitUntil !== undefined ? (
            <>
              Disney asked to slow down until{' '}
              <Time time={syncedParkTimeAt(status.waitUntil)} />
            </>
          ) : status.consecutiveFailures > 0 ? (
            <>
              {status.consecutiveFailures} failed{' '}
              {status.consecutiveFailures === 1 ? 'check' : 'checks'}
              {status.lastError ? `: ${status.lastError}` : ''}
            </>
          ) : (
            'Disney pushed back on a request'
          )}
        </p>
      )}
      {shown.length > 0 && (
        <ul className="mt-2 list-none" aria-label="Rides being watched">
          {shown.map(row => (
            <li
              key={row.experienceId}
              className="border-t border-white/15 py-2 leading-none"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 flex-1 break-words text-base font-semibold leading-tight line-clamp-2">
                  {row.name}
                </span>
                {row.at && (
                  <span className="shrink-0 text-sm leading-tight text-gray-200">
                    {formatTime(String(row.at))}
                  </span>
                )}
              </div>
              <p className="m-0 text-sm leading-tight text-gray-100 line-clamp-2">
                {pocketStatusLine(row)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <p className="mt-1 text-center text-sm text-gray-400">
          + {hidden} more
        </p>
      )}
    </div>
  );
}
