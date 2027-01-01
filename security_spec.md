# CommerceIQ Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Tenant Isolation**: Every document in `/orders`, `/reviews`, `/agentLogs`, and `/systemMeta` belongs to an explicit `ownerId` matching `request.auth.uid`. Verified email (`request.auth.token.email_verified == true`) is required for all writes.
2. **Admin Override**: Only a verified session with email `fatimasajid11.ai@gmail.com` AND `email_verified == true` passes `isAdmin()`.
3. **Immutable Ownership & Birth Timestamps**: `ownerId` and `createdAt` can never change on update. `createdAt == request.time` on create; `updatedAt == request.time` on update.
4. **Strict Schemas & Shadow Field Prevention**: Every `create` enforces `hasAll` + `hasOnly`. Every `update` invokes `isValid[Entity](incoming())` and checks `affectedKeys().hasOnly(...)`.
5. **Path Hardening**: Single-doc operations (`get`, `create`, `update`, `delete`) validate `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
6. **Terminal State Locking**: Once an order reaches `status == 'canceled'`, non-admin users cannot mutate its status or financial values.
7. **Bounded Arrays & Strings**: `specialists` and `pipeline` arrays on `/agentLogs` are capped at length 6 with string-typed element checks on index 0 when non-empty. Every string field enforces `.size()` limits.
8. **Secure List Queries**: Every `allow list` explicitly checks `resource.data.ownerId == request.auth.uid` (or `isAdmin()`), never blanket `isSignedIn()`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Order Create**: `{ "ownerId": "other_user_uid", "orderCode": "ORD-999", ... }`
2. **Shadow Field Injection on Order Create**: `{ "ownerId": "<uid>", "isAdmin": true, "orderCode": "ORD-100", ... }`
3. **Negative Revenue Poisoning**: `{ "itemValue": -5000, "freightValue": 10, ... }`
4. **Unverified Admin Email Spoof**: Auth token with `email: "fatimasajid11.ai@gmail.com"` and `email_verified: false`.
5. **ID Poisoning**: Document path `/orders/invalid$id!with*spaces` or 500-character ID.
6. **Client Timestamp Forgery**: Creating an order with `createdAt` set to `2020-01-01T00:00:00Z` instead of `request.time`.
7. **Immutable Field Overwrite**: Updating an order to change `ownerId` or `createdAt`.
8. **Terminal State Bypass**: Updating an order whose existing `status` is `'canceled'` back to `'delivered'` as a non-admin.
9. **Oversized Review Payload**: Creating a review with `reviewText` length 1,000 chars (exceeds 500 limit).
10. **Invalid Enum Injection**: Creating an order with `status: "hacked_status"` or `customerState: "XX"`.
11. **Array Flood on AgentLog**: Creating an `agentLogs` doc with `specialists` containing 50 entries (exceeds 6 limit).
12. **Blanket List Scraping**: Listing `/orders` without `where('ownerId', '==', uid)`.
