# Security Specification: 栖居账本 (Co-Living Ledger)

## 1. Data Invariants
1. **Authentication & Email Verification**: All reads and writes require a signed-in Firebase Auth user with `request.auth.token.email_verified == true`.
2. **Household Isolation (No Blanket Reads)**: Only the household creator (`ownerUid == request.auth.uid`) or the explicitly invited partner (`request.auth.token.email in memberEmails`) can read, list, create, update, or delete records within that household.
3. **Master Gate Sync**: Every subcollection write (`accounts`, `expenses`, `incomes`) validates the parent `/households/{householdId}` document via `get()` and enforces `incoming().ownerUid == parent.ownerUid`.
4. **Immutable Ownership & Timestamps**: `ownerUid` and `createdAt` can never change after creation; `createdAt` on create and `updatedAt` on create/update must strictly equal `request.time`.
5. **Lock Integrity Against Deletion & Silent Edits**: Locked `expenses` and `incomes` (`lockByA == true || lockByB == true`) CANNOT be deleted (`allow delete` requires `!existing().lockByA && !existing().lockByB`) and CANNOT have their financial fields (`amount`, `title`, `date`, `majorCategory`, etc.) modified until unlocked.
6. **Strict Schema & Bounds**: Every string has explicit `.size()` bounds; IDs match `^[a-zA-Z0-9_\-]+$`; `amount > 0`; `hasAll` + `hasOnly` prevents shadow/ghost fields.

## 2. The "Dirty Dozen" Attack Payloads (Must All Be Denied)
1. **Unauthenticated read/write**: `auth = null` attempting `get /households/{uid}` -> `PERMISSION_DENIED`.
2. **Unverified email spoofing**: `auth = { uid: 'attacker', token: { email: 'partner@gmail.com', email_verified: false } }` attempting `get /households/{ownerUid}` -> `PERMISSION_DENIED`.
3. **Cross-tenant list scraping**: `auth = { uid: 'stranger', token: { email: 'stranger@gmail.com', email_verified: true } }` listing `/households` without matching `ownerUid` or `memberEmails` -> `PERMISSION_DENIED`.
4. **Identity spoofing on create**: Attacker creating `/households/victimUid` with `ownerUid: 'victimUid'` while signed in as `attacker` -> `PERMISSION_DENIED`.
5. **Ghost/Shadow field injection**: Creating an `ExpenseRecord` with an extra `isAdmin: true` field -> `PERMISSION_DENIED` (`hasOnly` blocks it).
6. **ID poisoning (1.5KB path variable)**: Creating `/households/{uid}/expenses/{1500_char_id}` -> `PERMISSION_DENIED` (`isValidId` blocks it).
7. **Timestamp forgery**: Creating an `ExpenseRecord` with client-forged `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Negative or zero amount injection**: Creating an `ExpenseRecord` with `amount: -500` or `amount: 0` -> `PERMISSION_DENIED`.
9. **Deleting a dual-locked record**: Attempting `delete` on `/households/{uid}/expenses/{id}` where `lockByA == true && lockByB == true` -> `PERMISSION_DENIED`.
10. **Editing amount on a locked record**: Attempting `update` to change `amount` while `lockByA == true` -> `PERMISSION_DENIED`.
11. **Array flooding on memberEmails**: Attempting `create` or `update` with `memberEmails.size() > 2` -> `PERMISSION_DENIED`.
12. **Mutating immortal ownerUid on update**: Attempting `update` to transfer `ownerUid` to another UID -> `PERMISSION_DENIED`.
