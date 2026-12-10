# Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Default-deny catch-all at `/databases/{database}/documents/{document=**}` blocks all unmodeled paths.
2. Only verified Firebase admins (`email_verified == true` and either bootstrapped owner email or an existing `/admins/{uid}` document) can read or write `/admins`, `/portal_snapshots`, or mutate `/public_announcements`.
3. Public reads on `/public_announcements` are strictly restricted to documents where `resource.data.published == true`; unpublished drafts are readable only by admins.
4. Every write enforces strict schema validation (`hasAll`, `hasOnly`, `.size()` caps, regex ID validation `^[a-zA-Z0-9_\-]+$`, server timestamp `request.time` enforcement, immutable `createdAt`/`ownerId`).
5. No user may self-assign admin status in `/admins/{uid}`.

## 2. Dirty Dozen Attack Payloads
1. Unauthenticated create on `/admins/hacker` (`request.auth == null`).
2. Non-admin authenticated user attempting to promote themselves by writing `/admins/{uid}` with `role: "SUPER_ADMIN"`.
3. Spoofed email claim where `request.auth.token.email == "ahsrad9@gmail.com"` but `email_verified == false`.
4. Shadow field injection on `/portal_snapshots/snap1` adding ghost key `isVerified: true`.
5. Oversized ID path poisoning (`1500` character ID) on `/portal_snapshots/{longId}`.
6. Oversized string field (`summaryTitle` > 160 chars) on `/portal_snapshots/snap1`.
7. Client-forged `createdAt` timestamp (not equal to `request.time`) on `/portal_snapshots/snap1`.
8. Changing immutable `ownerId` or `createdAt` on `/portal_snapshots/snap1` update.
9. Non-admin reading unpublished draft in `/public_announcements` (`published == false`).
10. Non-admin attempting `list` query on `/portal_snapshots` without admin privileges.
11. Invalid category enum (`"Hacked"`) in `/public_announcements`.
12. Deleting `/admins/{uid}` as a non-admin user.
