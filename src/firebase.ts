import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signOut, 
  onAuthStateChanged,
  User 
} from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore,
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  collection, 
  getDocFromServer,
  onSnapshot,
  query,
  orderBy,
  limit,
  startAfter,
  where,
  serverTimestamp,
  Timestamp,
  getCountFromServer,
  type QueryDocumentSnapshot,
  type DocumentData
} from 'firebase/firestore';
import baseFirebaseConfig from '../firebase-applet-config.json';

function pickEnv(val: unknown, fallback: string): string {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

export const activeFirebaseConfig = {
  apiKey: pickEnv(import.meta.env.VITE_FIREBASE_API_KEY, baseFirebaseConfig.apiKey),
  authDomain: pickEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, baseFirebaseConfig.authDomain),
  projectId: pickEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID, baseFirebaseConfig.projectId),
  appId: pickEnv(import.meta.env.VITE_FIREBASE_APP_ID, baseFirebaseConfig.appId),
  storageBucket: pickEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET, baseFirebaseConfig.storageBucket),
  messagingSenderId: pickEnv(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    baseFirebaseConfig.messagingSenderId
  ),
  measurementId: pickEnv(
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
    baseFirebaseConfig.measurementId || ''
  ),
  firestoreDatabaseId: pickEnv(
    import.meta.env.VITE_FIREBASE_DATABASE_ID,
    baseFirebaseConfig.firestoreDatabaseId || ''
  )
};

const app = initializeApp(activeFirebaseConfig);

export const auth = getAuth(app);
export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true
  },
  activeFirebaseConfig.firestoreDatabaseId || undefined
);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Connection test on boot as required by skill instructions
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'skills', '_connection_test_'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

testConnection();

export {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  type User,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  startAfter,
  where,
  serverTimestamp,
  Timestamp,
  getCountFromServer,
  type QueryDocumentSnapshot,
  type DocumentData
};
