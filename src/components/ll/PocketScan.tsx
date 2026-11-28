import { use, useSyncExternalStore } from 'react';

import { LLMP } from '@/api/itinerary';
import { heldSingleLL } from '@/autopilot/ill';
import {
  lastPushback,
  recentPushback,
  subscribePushback,
} from '@/autopilot/pushback';
import { rideRows, statusListOrder } from '@/autopilot/rideStatus';
import { syncedParkTimeAt } from '@/autopilot/schedule';
import { modeText } from '@/autopilot/status';
import { WatchTarget } from '@/autopilot/watchlist';
import { Time } from '@/components/Time';
import { AutopilotState } from '@/contexts/AutopilotContext';
import BookingDateContext from '@/contexts/BookingDateContext';
import ParkContext from '@/contexts/ParkContext';
import PlansContext from '@/contexts/PlansContext';
import { ParkTime, formatDate, parkDate } from '@/datetime';

/** About five rides fit a 360px-wide phone without scrolling. */
export const POCKET_RIDE_LIMIT = 5;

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
          <div className="text-3xl font-bold leading-tight">
            {phaseLabel(status)}
          </div>
        )}
        {where && <p className="mt-1 text-base text-gray-300">{where}</p>}
        <p className="mt-1 text-sm text-gray-400">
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
        <ul className="mt-3 space-y-1.5" aria-label="Rides being watched">
          {shown.map(row => (
            <li
              key={row.experienceId}
              className="border-t border-white/15 pt-1"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-lg font-semibold leading-tight">
                  {row.name}
                </span>
                {row.at && (
                  <Time
                    time={row.at}
                    className="shrink-0 text-sm font-normal text-gray-400"
                  />
                )}
              </div>
              <p className="line-clamp-2 text-base leading-snug text-gray-200">
                {row.message}
              </p>
              {row.held && (
                <p className="truncate text-sm text-gray-400">
                  Holding <Time time={row.held.start} />
                  {row.held.end && (
                    <>
                      –
                      <Time time={row.held.end} />
                    </>
                  )}
                </p>
              )}
              {row.bookedIll ? (
                <p className="text-sm text-gray-400">
                  Booked · watching for better
                </p>
              ) : (
                row.ill && (
                  <p className="text-sm text-gray-400">
                    Single LL · alert only
                  </p>
                )
              )}
              {row.paused && row.message !== 'Paused' && (
                <p className="text-sm text-gray-500">Paused</p>
              )}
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
