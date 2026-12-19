import { LLMP, isLLMP } from '@/api/itinerary';
import { skipText } from '@/autopilot/events';
import { ILL_ALERT } from '@/autopilot/ill';
import { BookingLogEntry, Skip } from '@/contexts/AutopilotContext';
import { ParkTime, formatTime, parkDate } from '@/datetime';

import { WatchTarget } from './watchlist';

export type RideLevel = 'info' | 'warn' | 'error';

/** The latest thing Autopilot has to say about one attraction. */
export interface RideCheck {
  experienceId: string;
  name: string;
  at: ParkTime;
  message: string;
  level: RideLevel;
  /** How many times this ride has been considered since the run started. */
  checks: number;
}

export interface RideStatusRow {
  experienceId: string;
  name: string;
  paused: boolean;
  at?: ParkTime;
  message: string;
  level: RideLevel | 'muted';
  checks?: number;
  /** The return window currently held, when plans show one for this day. */
  held?: { start: ParkTime; end?: ParkTime };
  /** A paid Single Lightning Lane watch. Alert only. */
  ill?: boolean;
  /** This Single LL watch is for a return the party already holds. */
  bookedIll?: boolean;
}

/**
 * A log row, in the words a per-ride line uses.
 *
 * The attraction's name is the row heading, so it is not repeated here.
 */
export function messageForLog(entry: BookingLogEntry): {
  message: string;
  level: RideLevel;
} {
  switch (entry.status) {
    case 'booked':
      return {
        level: 'info',
        message: entry.returnTime
          ? `Booked for ${formatTime(entry.returnTime)}`
          : 'Booked',
      };
    case 'modified':
      return {
        level: 'info',
        message: entry.returnTime
          ? `Moved to ${formatTime(entry.returnTime)}`
          : 'Moved',
      };
    case 'swapped':
      return {
        level: 'info',
        message: entry.replacedName
          ? `Swapped in, gave up ${entry.replacedName}`
          : 'Swapped in',
      };
    case 'dry-run':
      return { level: 'info', message: 'Would have acted' };
    case 'skipped':
      return {
        level: 'info',
        message: `Skipped: ${skipText(entry.detail ?? '')}`,
      };
    case 'unknown':
      return { level: 'warn', message: 'No answer -- check Disney Plans' };
    case 'failed':
      return {
        level: 'warn',
        message: entry.detail ? `Failed: ${entry.detail}` : 'Failed',
      };
    case 'ill':
      return {
        level: 'info',
        message: entry.detail?.startsWith('Better Single LL')
          ? entry.detail
          : entry.detail
            ? `${ILL_ALERT} · ${entry.detail}`
            : ILL_ALERT,
      };
  }
}

export interface RideRowInput {
  /** Already in the order to show, lowest rank first. */
  targets: WatchTarget[];
  checks?: Record<string, RideCheck>;
  /** Newest first. Used when a ride has no recorded check yet. */
  bookingLog?: BookingLogEntry[];
  lastSkip?: Skip;
  held?: LLMP[];
  /** Experience ids of Single LL passes already held, for the status mark. */
  bookedIllIds?: ReadonlySet<string>;
  /** Names a target when the tipboard has not loaded it. */
  nameOf?: (target: WatchTarget) => string;
}

const WAITING = 'Waiting for first check';

/**
 * Order for the refreshing status lists: Today and the pocket screen.
 *
 * Single LL watches come first, in the order they were given, so a long
 * regular list cannot push one under "+ N more". Regular watches keep
 * priority order. This does not feed booking or the scan.
 */
export function statusListOrder(targets: WatchTarget[]): WatchTarget[] {
  const regular = targets
    .filter(target => !target.ill)
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  return [...targets.filter(target => target.ill), ...regular];
}

function heldFor(
  bookings: LLMP[] | undefined,
  experienceId: string
): RideStatusRow['held'] {
  const booking = bookings?.find(
    item => isLLMP(item) && item.facilityId === experienceId
  );
  if (!booking) return undefined;
  const start = booking.start.time;
  const end = booking.end?.time;
  if (!start) return undefined;
  return { start, ...(end ? { end } : {}) };
}

/**
 * One row per watched ride, in the order `targets` is given.
 *
 * A recorded check wins. Otherwise the newest log row or skip for that
 * ride is used, and a ride nothing has touched yet says it is waiting.
 */
export function rideRows({
  targets,
  checks = {},
  bookingLog = [],
  lastSkip,
  held,
  bookedIllIds,
  nameOf = target => target.name ?? target.experienceId,
}: RideRowInput): RideStatusRow[] {
  return targets.map(target => {
    const name = nameOf(target);
    const recorded = checks[target.experienceId];
    const fromLog = bookingLog.find(entry => entry.name === name);
    const fromSkip =
      lastSkip && (lastSkip.name === name || lastSkip.name === target.name)
        ? lastSkip
        : undefined;
    let message = WAITING;
    let level: RideStatusRow['level'] = 'muted';
    let at: ParkTime | undefined;
    let count: number | undefined;

    if (recorded) {
      message = recorded.message;
      level = recorded.level;
      at = recorded.at;
      count = recorded.checks;
    } else if (fromLog && fromSkip) {
      const logTime = +fromLog.at;
      const skipTime = +fromSkip.at;
      if (skipTime >= logTime) {
        message = `Skipped: ${skipText(fromSkip.reason, fromSkip.detail)}`;
        level = 'info';
        at = fromSkip.at;
      } else {
        const described = messageForLog(fromLog);
        message = described.message;
        level = described.level;
        at = fromLog.at;
      }
    } else if (fromLog) {
      const described = messageForLog(fromLog);
      message = described.message;
      level = described.level;
      at = fromLog.at;
    } else if (fromSkip) {
      message = `Skipped: ${skipText(fromSkip.reason, fromSkip.detail)}`;
      level = 'info';
      at = fromSkip.at;
    }

    return {
      experienceId: target.experienceId,
      name: recorded?.name ?? name,
      paused: !!target.paused,
      at,
      message,
      level,
      ...(count !== undefined ? { checks: count } : {}),
      ...(target.ill ? { ill: true } : {}),
      ...(target.ill && bookedIllIds?.has(target.experienceId)
        ? { bookedIll: true }
        : {}),
      held: heldFor(held, target.experienceId),
    };
  });
}

const BOOKED_STATUS = 'Booked · watching for better';

/** "7:15 PM–8:15 PM" when both ends share a period, otherwise both times. */
function holdingRange(held: { start: ParkTime; end?: ParkTime }): string {
  const start = formatTime(String(held.start));
  if (!held.end) return `holding ${start}`;
  const end = formatTime(String(held.end));
  const [startClock, startPeriod] = start.split(' ');
  const [endClock, endPeriod] = end.split(' ');
  if (startPeriod && startPeriod === endPeriod) {
    return `holding ${startClock}–${endClock} ${endPeriod}`;
  }
  return `holding ${start}–${end}`;
}

/**
 * Status and hold on one line. A second line that only repeats the status
 * is left off.
 */
export function pocketStatusLine(row: RideStatusRow): string {
  const message = row.message.trim();
  const parts: string[] = [];
  if (message) parts.push(message);
  if (row.held) parts.push(holdingRange(row.held));
  if (row.bookedIll && !message.startsWith(BOOKED_STATUS)) {
    parts.push(BOOKED_STATUS);
  }
  if (row.ill && !row.bookedIll && !message.includes('Single LL')) {
    parts.push('Single LL · alert only');
  }
  if (row.paused && message !== 'Paused') parts.push('Paused');
  return parts.join(' · ');
}

/** Park day of a held Lightning Lane, for callers that filter first. */
export function heldOn(bookings: LLMP[], date: string): LLMP[] {
  return bookings.filter(booking => parkDate(booking.start) === date);
}
