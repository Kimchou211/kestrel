# Security Specification — Kestrel Desk Firestore Rules

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
2. A `TradingSignal`, `JournalEntry`, or `BacktestRun` document must always carry `userId == request.auth.uid`, validated on create and immutable on update.
3. All document IDs (`userId`, `signalId`, `entryId`, `runId`) must match `^[a-zA-Z0-9_-]+$` and be `<= 128` characters.
4. No list query may return records belonging to another user (`resource.data.userId == request.auth.uid`).
5. Terminal outcome states on journal entries (`WIN`, `LOSS`, `BREAKEVEN`) cannot be modified back to `OPEN`, and `createdAt` timestamps are immutable and server-verified (`request.time`) on creation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read/write on `/users/u1` -> `PERMISSION_DENIED`
2. Cross-user read on `/users/otherUser` -> `PERMISSION_DENIED`
3. Unverified email write on `/signals/sig1` (`email_verified: false`) -> `PERMISSION_DENIED`
4. Identity spoofing on create: `/signals/sig1` with `userId: "victimUid"` -> `PERMISSION_DENIED`
5. Shadow field injection on `/users/u1` (`isAdmin: true`) -> `PERMISSION_DENIED`
6. Oversized ID poisoning (`/signals/aaaa...200chars`) -> `PERMISSION_DENIED`
7. Oversized string payload on `JournalEntry.notes` (`> 2000` chars) -> `PERMISSION_DENIED`
8. Invalid enum on `TradingSignal.direction` (`"YOLO_LONG"`) -> `PERMISSION_DENIED`
9. Client timestamp tampering (`createdAt` != `request.time`) -> `PERMISSION_DENIED`
10. Cross-user list query without `userId` filter -> `PERMISSION_DENIED`
11. Mutating immutable `userId` or `createdAt` on `JournalEntry` update -> `PERMISSION_DENIED`
12. Re-opening a closed `JournalEntry` (`WIN` -> `OPEN`) -> `PERMISSION_DENIED`
