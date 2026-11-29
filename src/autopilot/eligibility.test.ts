import { Guests } from '@/api/ll';
import { ParkTime } from '@/datetime';

import { explainIneligible, partyForModify } from './eligibility';

const mickey = { id: 'xid-mickey', name: 'Mickey Mouse' };
const minnie = { id: 'xid-minnie', name: 'Minnie Mouse' };

/**
 * What the guests call returns for an attraction the party already holds:
 * nobody eligible, both holders flagged because they have it.
 */
function holding(guests: { id: string; name: string }[]): Guests {
  return {
    eligible: [],
    ineligible: guests.map(guest => ({
      ...guest,
      ineligibleReason: 'EXPERIENCE_LIMIT_REACHED' as const,
    })),
  };
}

describe('partyForModify()', () => {
  it('counts guests who already hold the booking as eligible to move it', () => {
    const party = partyForModify(holding([mickey, minnie]), [
      { ...mickey, entitlementId: 'ent-mickey' },
      { ...minnie, entitlementId: 'ent-minnie' },
    ]);
    expect(party.guests.eligible.map(guest => guest.id)).toEqual([
      'xid-mickey',
      'xid-minnie',
    ]);
    expect(party.guests.eligible.every(guest => !guest.ineligibleReason)).toBe(
      true
    );
    expect(party.holders.map(guest => guest.entitlementId)).toEqual([
      'ent-mickey',
      'ent-minnie',
    ]);
  });

  it('moves an original booking whose entitlement guest ids are not the planning ids', () => {
    // Booked in Disney's app and never modified: the itinerary still names
    // each guest by the id the entitlement was issued under. The guests call
    // knows them by the planning id, and only a modify rewrites the
    // entitlement onto that id.
    const party = partyForModify(holding([mickey, minnie]), [
      {
        id: 'swid-mickey',
        name: 'Mickey Mouse',
        entitlementId: 'original-mickey',
      },
      {
        id: 'swid-minnie',
        name: 'Minnie Mouse',
        entitlementId: 'original-minnie',
      },
    ]);
    expect(party.guests.eligible.map(guest => guest.id)).toEqual([
      'xid-mickey',
      'xid-minnie',
    ]);
    expect(party.holders).toEqual([
      {
        id: 'xid-mickey',
        name: 'Mickey Mouse',
        entitlementId: 'original-mickey',
        sourceId: 'swid-mickey',
      },
      {
        id: 'xid-minnie',
        name: 'Minnie Mouse',
        entitlementId: 'original-minnie',
        sourceId: 'swid-minnie',
      },
    ]);
  });

  it('keeps a reissued entitlement that the guests call already lists as eligible', () => {
    const reported: Guests = { eligible: [mickey, minnie], ineligible: [] };
    const party = partyForModify(reported, [
      { ...mickey, entitlementId: 'reissued-mickey' },
      { ...minnie, entitlementId: 'reissued-minnie' },
    ]);
    expect(party.guests.eligible.map(guest => guest.id)).toEqual([
      'xid-mickey',
      'xid-minnie',
    ]);
    expect(party.holders.map(guest => guest.id)).toEqual([
      'xid-mickey',
      'xid-minnie',
    ]);
  });

  it('leaves a real reason in place and names it', () => {
    const reported: Guests = {
      eligible: [],
      ineligible: [
        { ...mickey, ineligibleReason: 'EXPERIENCE_LIMIT_REACHED' },
        { ...minnie, ineligibleReason: 'INVALID_PARK_ADMISSION' },
      ],
    };
    const party = partyForModify(reported, [
      { ...mickey, entitlementId: 'ent-mickey' },
      { ...minnie, entitlementId: 'ent-minnie' },
    ]);
    expect(party.guests.eligible.map(guest => guest.id)).toEqual([
      'xid-mickey',
    ]);
    expect(explainIneligible(party.guests)).toBe(
      'Minnie Mouse: no valid park admission'
    );
  });

  it('does not invent eligibility when there is no booking to move', () => {
    const reported = holding([mickey]);
    expect(partyForModify(reported, [])).toEqual({
      guests: reported,
      holders: [],
    });
  });

  it('names a too-early guest with the time Disney gave', () => {
    const guests = partyForModify(
      {
        eligible: [],
        ineligible: [
          {
            ...mickey,
            ineligibleReason: 'TOO_EARLY',
            eligibleAfter: new ParkTime(9, 20),
          },
        ],
      },
      []
    ).guests;
    expect(explainIneligible(guests)).toBe(
      'Mickey Mouse: too early (eligible at 9:20 AM)'
    );
  });
});
