import { DISNEY_APP_URL } from '@/autopilot/ill';
import { RideStatusRow } from '@/autopilot/rideStatus';
import { Time } from '@/components/Time';

const LEVEL_CLASS = {
  info: 'text-gray-800',
  warn: 'text-amber-800',
  error: 'text-red-700',
  muted: 'text-gray-500',
} as const;

/**
 * One compact group per watched ride, in the order given.
 *
 * The shared cadence, refill window and local timing stay on
 * `AutopilotStatus`. This list is only what differs from ride to ride.
 */
export default function RideStatusList({ rows }: { rows: RideStatusRow[] }) {
  if (rows.length === 0) return null;
  return (
    <ul
      className="mt-3 divide-y divide-gray-200 border-y border-gray-200 text-sm"
      aria-label="Rides being watched"
    >
      {rows.map(row => (
        <li key={row.experienceId} className="py-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 truncate font-semibold">
              {row.name}
              {row.ill && (
                <span className="ml-1 text-xs font-normal text-gray-500">
                  Single LL
                </span>
              )}
            </span>
            {row.at && (
              <Time time={row.at} className="shrink-0 text-xs text-gray-500" />
            )}
          </div>
          <p className={`break-words ${LEVEL_CLASS[row.level]}`}>
            {row.message}
          </p>
          {row.bookedIll && !row.message.startsWith('Booked ·') && (
            <p className="text-xs text-gray-600">
              Booked · watching for better
            </p>
          )}
          {row.ill &&
            (row.message.startsWith('Single LL available') ||
              row.message.startsWith('Better Single LL')) && (
              <p>
                <a
                  className="underline"
                  href={DISNEY_APP_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open Disney
                </a>
                {!row.bookedIll && (
                  <span className="text-gray-500"> · alert only</span>
                )}
              </p>
            )}
          <p className="text-xs text-gray-500">
            {row.held && (
              <>
                Holding <Time time={row.held.start} />
                {row.held.end && (
                  <>
                    –
                    <Time time={row.held.end} />
                  </>
                )}
              </>
            )}
            {row.checks !== undefined && row.checks > 0 && (
              <>
                {row.held ? ' · ' : ''}
                {row.checks} {row.checks === 1 ? 'check' : 'checks'}
              </>
            )}
            {row.paused && row.message !== 'Paused' && (
              <>
                {row.held || (row.checks !== undefined && row.checks > 0)
                  ? ' · '
                  : ''}
                paused
              </>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
