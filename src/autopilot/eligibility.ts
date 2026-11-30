import { typelessId } from '@/api/itinerary';
import { Guest, Guests } from '@/api/ll';
import { formatTime } from '@/datetime';

/**
 * Why a guest cannot be booked, in the words the Today line uses.
 *
 * Disney's code stays available when we have not named it.
 */
export function ineligibleReasonText(guest: Guest): string {
  switch (guest.ineligibleReason) {
    case 'EXPERIENCE_LIMIT_REACHED':
      return 'already has this Lightning Lane';
    case 'NOT_IN_PARTY':
      return 'not in the selected party';
    case 'TOO_EARLY':
      return guest.eligibleAfter
        ? `too early (eligible at ${formatTime(guest.eligibleAfter)})`
        : 'too early';
    case 'INVALID_PARK_ADMISSION':
      return 'no valid park admission';
    case 'MULTI_PASS_NEEDED':
      return 'no Multi Pass';
    case 'TIER_LIMIT_REACHED':
      return 'Tier 1 limit reached';
    case 'REDEMPTION_NEEDED':
      return 'needs to redeem another Lightning Lane first';
    case 'TOO_EARLY_FOR_NEXT_PARK':
      return 'too early for the next park';
    default:
      return guest.ineligibleReason ?? 'ineligible';
  }
}

/** One clause per guest still ineligible, for the "nobody was eligible" line. */
export function explainIneligible(guests: Guests): string {
  if (guests.ineligible.length === 0) return 'Disney listed no one';
  return guests.ineligible
    .map(guest => `${guest.name}: ${ineligibleReasonText(guest)}`)
    .join('; ');
}

/** A guest on the reservation being moved, as the itinerary listed them. */
export interface ModifyHolder {
  id: string;
  name: string;
  entitlementId?: string;
  /** The id the itinerary used, when `id` was rewritten to the planning id. */
  sourceId?: string;
}

export interface ModifyParty {
  guests: Guests;
  /**
   * Holders who may be on the modify, with ids the planning call will accept.
   *
   * Empty when the itinerary listed nobody, so the guests call stands as-is.
   */
  holders: ModifyHolder[];
}

const sameId = (a: string, b: string) => typelessId(a) === typelessId(b);

const sameName = (a: string, b: string) => {
  const left = a.trim().toLowerCase();
  return left !== '' && left === b.trim().toLowerCase();
};

function withoutReason(guest: Guest): Guest {
  const next: Guest = { ...guest };
  delete next.ineligibleReason;
  delete next.eligibleAfter;
  return next;
}

/**
 * Who may be offered a change to a Lightning Lane they already hold.
 *
 * The guests call answers "who can book a new one". Someone who already holds
 * this attraction comes back `EXPERIENCE_LIMIT_REACHED`. That is the right
 * answer for a second pass and the wrong one for moving the pass they have,
 * which is why a never-modified booking said nobody was eligible.
 *
 * A modify Disney's own app has already done reissues the entitlement under
 * the planning guest id, and the guests call then lists those people as
 * eligible — so the same check starts working without this. An original
 * entitlement still carries the id it was booked under, which often does not
 * equal that planning id. Match on the id when it agrees, otherwise on the
 * guest's name, and send the planning id with the entitlement the itinerary
 * actually holds.
 *
 * Any other reason stays. A guest the call does not list at all stays on the
 * modify: the entitlement names them, and that is who Disney's app moves.
 */
export function partyForModify(
  reported: Guests,
  holders: ModifyHolder[]
): ModifyParty {
  if (holders.length === 0) return { guests: reported, holders: [] };

  const roster = [...reported.eligible, ...reported.ineligible];
  const used = new Set<string>();
  const promoted = new Map<string, Guest>();
  const reconciled: ModifyHolder[] = [];
  const blocked: Guest[] = [];
  const pending: ModifyHolder[] = [];

  const claim = (guest: Guest) => {
    used.add(guest.id);
  };
  const accept = (holder: ModifyHolder, guest: Guest) => {
    claim(guest);
    const cleared = withoutReason({
      ...guest,
      name: guest.name || holder.name,
    });
    promoted.set(cleared.id, cleared);
    reconciled.push({
      ...holder,
      id: cleared.id,
      name: cleared.name,
      sourceId: holder.id,
    });
  };

  for (const holder of holders) {
    const byId = roster.find(
      guest => !used.has(guest.id) && sameId(guest.id, holder.id)
    );
    const named = roster.filter(
      guest => !used.has(guest.id) && sameName(guest.name, holder.name)
    );
    const match = byId ?? (named.length === 1 ? named[0] : undefined);
    if (
      match &&
      match.ineligibleReason &&
      match.ineligibleReason !== 'EXPERIENCE_LIMIT_REACHED'
    ) {
      claim(match);
      blocked.push(match);
      continue;
    }
    if (match) {
      accept(holder, match);
      continue;
    }
    pending.push(holder);
  }

  // Neither id nor name lined up. The guests call still flags whoever holds
  // the attraction; when the counts agree, those are these entitlements under
  // the planning ids a modify has not reissued yet.
  const holding = roster.filter(
    guest =>
      !used.has(guest.id) &&
      guest.ineligibleReason === 'EXPERIENCE_LIMIT_REACHED'
  );
  if (pending.length > 0 && pending.length === holding.length) {
    pending.forEach((holder, index) => accept(holder, holding[index]!));
  } else {
    for (const holder of pending) {
      const id = typelessId(holder.id);
      promoted.set(id, { id, name: holder.name });
      reconciled.push({ ...holder, id, sourceId: holder.id });
    }
  }

  const seen = new Set<string>();
  const eligible = [...reported.eligible, ...promoted.values()].filter(
    guest => {
      if (blocked.some(item => item.id === guest.id)) return false;
      if (seen.has(guest.id)) return false;
      seen.add(guest.id);
      return true;
    }
  );
  const ineligible = [
    ...reported.ineligible.filter(guest => !promoted.has(guest.id)),
    ...blocked.filter(
      guest => !reported.ineligible.some(item => item.id === guest.id)
    ),
  ];
  return { guests: { eligible, ineligible }, holders: reconciled };
}
