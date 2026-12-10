import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
  collection,
  getDocs,
  query,
  limit,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  testConnection();
}

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const logOutFirebase = () => signOut(auth);

export async function saveCloudBackupSnapshot(params: {
  summaryTitle: string;
  studentCount: number;
  resultCount: number;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google first to sync to Firestore.');
  const snapshotId = `snap_${Date.now()}`;
  const path = `portal_snapshots/${snapshotId}`;
  try {
    await setDoc(doc(db, 'portal_snapshots', snapshotId), {
      ownerId: user.uid,
      summaryTitle: params.summaryTitle.slice(0, 160),
      studentCount: params.studentCount,
      resultCount: params.resultCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return snapshotId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listCloudBackupSnapshots(): Promise<Array<{ id: string; summaryTitle: string; studentCount: number; resultCount: number }>> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'portal_snapshots';
  try {
    const q = query(collection(db, path), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      summaryTitle: String(d.data().summaryTitle || ''),
      studentCount: Number(d.data().studentCount || 0),
      resultCount: Number(d.data().resultCount || 0),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
