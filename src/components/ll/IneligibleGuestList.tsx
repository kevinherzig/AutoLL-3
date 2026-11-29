import { use } from 'react';

import { ineligibleReasonText } from '@/autopilot/eligibility';
import GuestList from '@/components/GuestList';
import PartyContext from '@/contexts/PartyContext';

export default function IneligibleGuestList() {
  const { ineligible } = use(PartyContext);
  return (
    <GuestList
      guests={ineligible}
      conflicts={Object.fromEntries(
        ineligible.map(guest => [guest.id, ineligibleReasonText(guest)])
      )}
    />
  );
}
