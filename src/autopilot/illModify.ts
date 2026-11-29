import { RequestControl, RequestError } from '@/api/client';
import { LLMP, LightningLane } from '@/api/itinerary';
import { Guest, Offer, OfferExperience } from '@/api/ll';
import { ParkTime, formatTime } from '@/datetime';

import { modifyBar, moveIsWanted } from './automodify';
import { mutationId } from './lease';
import {
  MAX_MUTATION_MS,
  MutationOperation,
  mutationControl,
} from './mutation';
import { WatchTarget, inWindow } from './watchlist';

/**
 * How long to wait before asking Disney to move the same Single Pass again.
 *
 * A 410 on one slot must not become a request on every poll. A later, better
 * time still waits out this gap.
 */
export const SINGLE_PASS_MODIFY_GAP_MS = 15 * 60 * 1000;

export function singlePassModifyDue(
  lastAttemptAt: number | undefined,
  now: number
): boolean {
  return (
    lastAttemptAt === undefined ||
    now - lastAttemptAt >= SINGLE_PASS_MODIFY_GAP_MS
  );
}

/** The same time rules a Multi Pass move uses, without the auto-move switch. */
export function singlePassTimeIsWanted(
  target: WatchTarget,
  held: ParkTime,
  next: ParkTime
): boolean {
  return (
    inWindow(next, target) &&
    moveIsWanted(target, held, next, modifyBar(target))
  );
}

export interface SinglePassModifyResult {
  status: 'modified' | 'failed' | 'skipped' | 'waiting' | 'dry-run';
  from?: ParkTime;
  to?: ParkTime;
  httpStatus?: number;
  /** Disney's response body, truncated, when a request was made. */
  body?: string;
}

function responseOf(error: unknown): { httpStatus?: number; body: string } {
  const response = (error as { response?: { status?: number; data?: unknown } })
    .response;
  let body = '';
  try {
    body = JSON.stringify(response?.data ?? null);
  } catch {
    body = '';
  }
  if (!body && error instanceof Error) body = error.message;
  return { httpStatus: response?.status, body: body.slice(0, 500) };
}

/**
 * Ask Disney to move a booked Single Pass with the Multi Pass modify calls.
 *
 * The local "not modifiable" flag is not consulted. The point of the request
 * is Disney's own status and body, which a local skip would hide.
 */
export async function attemptSinglePassModify(args: {
  target: WatchTarget;
  experience: OfferExperience;
  booking: LightningLane;
  held: ParkTime;
  candidate: ParkTime;
  dryRun?: boolean;
  now?: number;
  lastAttemptAt?: number;
  offer: (
    experience: OfferExperience,
    guests: Guest[],
    options: { booking: LLMP; targetTime: ParkTime }
  ) => Promise<Offer<LLMP>>;
  book: (
    offer: Offer<LLMP>,
    guests: Guest[],
    control: RequestControl
  ) => Promise<LLMP>;
}): Promise<SinglePassModifyResult> {
  const now = args.now ?? Date.now();
  if (!singlePassModifyDue(args.lastAttemptAt, now)) {
    return { status: 'waiting' };
  }
  if (!singlePassTimeIsWanted(args.target, args.held, args.candidate)) {
    return { status: 'skipped' };
  }
  if (args.dryRun) {
    return { status: 'dry-run', to: args.candidate, from: args.held };
  }
  const guests = args.booking.guests.map(guest => ({
    id: guest.id,
    name: guest.name,
    entitlementId: guest.entitlementId,
  }));
  if (guests.length === 0) {
    return { status: 'failed', body: 'Booking has no guests' };
  }
  const booking = {
    ...args.booking,
    subtype: 'MP' as const,
    modifiable: true,
  } as LLMP;
  const operation = new MutationOperation({
    id: mutationId(`ill-${args.booking.id}`),
    kind: 'modify',
    abandonAt: now + MAX_MUTATION_MS,
  });
  const control = mutationControl(operation, {
    evidence: {
      kind: 'modify',
      from: String(args.held),
      to: String(args.candidate),
      reservationIds: [
        args.booking.id,
        ...guests.map(guest => guest.entitlementId),
      ],
    },
    authorize: () => true,
  });
  try {
    const offer = await args.offer(args.experience, guests, {
      booking,
      targetTime: args.candidate,
    });
    const booked = await args.book(
      { ...offer, booking },
      guests.map(guest => ({ id: guest.id, name: guest.name })),
      control
    );
    return {
      status: 'modified',
      from: args.held,
      to: booked.start?.time ?? offer.start.time,
      httpStatus: 200,
    };
  } catch (error) {
    if (error instanceof RequestError || error instanceof Error) {
      const response = responseOf(error);
      return {
        status: 'failed',
        from: args.held,
        to: args.candidate,
        ...response,
      };
    }
    return { status: 'failed', body: String(error) };
  } finally {
    operation.settle();
  }
}

export function singlePassModifyLogDetail(
  result: SinglePassModifyResult
): string {
  if (result.status === 'modified') return '200';
  if (result.status === 'dry-run') return 'Not sent';
  const status =
    result.httpStatus === undefined ? 'no status' : String(result.httpStatus);
  return `${status} ${result.body ?? ''}`.trim();
}

export function betterSinglePassAlert(
  name: string,
  held: ParkTime,
  next: ParkTime
): {
  title: string;
  body: string;
} {
  return {
    title: `Better Single Pass: ${name}`,
    body: `${formatTime(held)} now, ${formatTime(next)} available`,
  };
}
