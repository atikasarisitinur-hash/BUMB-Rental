# Security Specification — BUMB RENTAL Firestore Rules

## 1. Data Invariants
1. **Identity & Privilege Separation**: Users may only create their own `/users/{uid}` document with `role == 'CUSTOMER'`. Role elevation to `STAFF` or `ADMIN` is exclusively controlled by an Admin updating `/admins/{uid}`, `/staff/{uid}`, and `/users/{uid}` together; client-supplied custom claims are never trusted.
2. **Email Verification Gate**: Every write operation (create, update, delete) and any verified admin/bootstrap check requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Referential Integrity & Atomicity**:
   - A `rentalBookingItems` document cannot be created without a corresponding `rentalBookings` document (`existsAfter`).
   - An `availabilityLocks` document created by a customer must have `kind == 'PENDING_BOOKING'`, `status == 'ACTIVE'`, `createdByUid == request.auth.uid`, and an atomic `rentalBookings` document (`existsAfter`).
   - A customer-submitted `payments` document must reference an existing `rentalTransactions` document (`exists`), must start in `status == 'PENDING'`, and for non-`COD` plans must attach a valid compressed `proofImageUrl` image data URI (`data:image/(png|jpeg|jpg|webp);base64,...`).
4. **PII Isolation**: Collections containing personal data (`users`, `customers`, `rentalBookings`, `rentalBookingItems`, `rentalTransactions`, `rentalTransactionItems`, `payments`, `complaints`) reject unauthenticated and non-owner `get` / `list` queries. Public reads are restricted strictly to non-PII catalog, inventory summary, SOP policy, and anonymous reservation windows (`availabilityLocks`).
5. **Temporal Integrity & Immutability**: All `createdAt` and `updatedAt` timestamps must match `request.time`. On updates, `createdAt`, `organizationId`, and `ownerUid` remain immutable.
6. **Terminal State Locking**: Once a `rentalBookings` document reaches `REJECTED`, `CANCELLED`, or `CONVERTED`, or a `rentalTransactions` document reaches `COMPLETED` or `CANCELLED`, or a `payments` document is `VOIDED` / `RECORDED`, non-admin actors cannot mutate it.
7. **Volumetric Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` with length `<= 128`, every string enforces a strict `.size()` upper bound matching `firebase-blueprint.json`, and `rulesJson` is bounded to `<= 30` items.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: `POST /users/{attackerUid}` with `{ uid: attackerUid, role: "ADMIN", ... }` by a non-admin verified user -> `PERMISSION_DENIED`.
2. **Profile Role Shadow Update**: `PATCH /users/{customerUid}` attempting `{ role: "ADMIN", updatedAt: request.time }` by the profile owner -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Signed-in user with `token.email == "atikasarisitinur@gmail.com"` and `token.email_verified == false` attempting `POST /products/{id}` -> `PERMISSION_DENIED`.
4. **Ghost Field Injection (Shadow Update)**: `PATCH /rentalBookings/{id}` including `{ status: "CANCELLED", isVerified: true, updatedAt: request.time }` -> `PERMISSION_DENIED`.
5. **Orphaned Booking Line Item**: `POST /rentalBookingItems/{itemId}` referencing a non-existent `bookingDocId` -> `PERMISSION_DENIED`.
6. **ID Poisoning Attack**: `PUT /categories/{1500_char_id}` with oversized or invalid-character document ID -> `PERMISSION_DENIED`.
7. **PII Blanket List Scraping**: Customer A issuing `list /rentalBookings` or `list /customers` without `where('ownerUid', '==', customerA.uid)` -> `PERMISSION_DENIED`.
8. **Cross-Tenant Booking Cancel**: Customer B attempting to update Customer A's `PENDING` booking to `CANCELLED` -> `PERMISSION_DENIED`.
9. **Client Payment Self-Verification**: Customer creating `payments/{id}` with `{ status: "RECORDED", amount: 500000, ... }` -> `PERMISSION_DENIED`.
10. **Forged Timestamp Injection**: Creating or updating a `rentalBookings` document with a backdated client `Date` instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
11. **Terminal State Resurrection**: Customer updating a `CONVERTED` or `REJECTED` booking back to `PENDING` -> `PERMISSION_DENIED`.
12. **Denial-of-Wallet Oversized String**: Customer submitting a booking with a `20000`-char `customerNotes` payload exceeding `maxLength: 800` -> `PERMISSION_DENIED`.
