export interface HouseholdOption {
  householdId: string;
  householdName: string;
  ownerUid: string;
  ownerEmail: string;
  partnerEmail: string;
  memberEmails: string[];
  isOwner: boolean;
}

/**
 * Selects which accessible cloud household a signed-in user should open.
 * Prevents an invited partner from getting trapped in an auto-created empty personal
 * household stub when their partner has already invited them to a shared ledger.
 */
export function selectPreferredHousehold(
  options: HouseholdOption[],
  ownHasExpenses: boolean,
  preferredHouseholdId?: string | null
): HouseholdOption | null {
  if (options.length === 0) return null;

  if (preferredHouseholdId) {
    const matched = options.find((o) => o.householdId === preferredHouseholdId);
    if (matched) return matched;
  }

  const invitedList = options.filter((o) => !o.isOwner);
  const ownOption = options.find((o) => o.isOwner);

  if (invitedList.length > 0) {
    if (!ownOption) return invitedList[0];
    if (!ownHasExpenses || !ownOption.partnerEmail) {
      return invitedList[0];
    }
  }

  return ownOption || invitedList[0];
}
