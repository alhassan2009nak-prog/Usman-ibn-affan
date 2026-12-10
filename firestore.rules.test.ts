/**
 * Security Rules Specification Verification Matrix (Phase 0 TDD)
 * Verifies all Dirty Dozen attack payloads against firestore.rules invariants.
 */

export interface RuleTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  invariant: string;
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  { id: 1, name: 'Unauthenticated admin write', collection: 'admins', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'isSignedIn() && isAdmin()' },
  { id: 2, name: 'Self-promotion to SUPER_ADMIN', collection: 'admins', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'Only existing verified admin can manage /admins' },
  { id: 3, name: 'Unverified email spoof attack', collection: 'portal_snapshots', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'request.auth.token.email_verified == true' },
  { id: 4, name: 'Shadow field injection (isVerified)', collection: 'portal_snapshots', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'data.keys().hasOnly(...)' },
  { id: 5, name: 'Oversized document ID poisoning', collection: 'portal_snapshots', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'isValidId(snapshotId)' },
  { id: 6, name: 'Oversized summaryTitle > 160 chars', collection: 'portal_snapshots', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'summaryTitle.size() <= 160' },
  { id: 7, name: 'Client-forged createdAt timestamp', collection: 'portal_snapshots', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'incoming().createdAt == request.time' },
  { id: 8, name: 'Mutating immutable ownerId on update', collection: 'portal_snapshots', operation: 'update', expected: 'PERMISSION_DENIED', invariant: 'incoming().ownerId == existing().ownerId' },
  { id: 9, name: 'Non-admin read of unpublished announcement', collection: 'public_announcements', operation: 'get', expected: 'PERMISSION_DENIED', invariant: 'resource.data.published == true || isAdmin()' },
  { id: 10, name: 'Non-admin list of portal_snapshots', collection: 'portal_snapshots', operation: 'list', expected: 'PERMISSION_DENIED', invariant: 'isAdmin() || resource.data.ownerId == request.auth.uid' },
  { id: 11, name: 'Invalid announcement category enum', collection: 'public_announcements', operation: 'create', expected: 'PERMISSION_DENIED', invariant: 'category in [...]' },
  { id: 12, name: 'Non-admin delete of admin roster', collection: 'admins', operation: 'delete', expected: 'PERMISSION_DENIED', invariant: 'isAdmin()' },
];
