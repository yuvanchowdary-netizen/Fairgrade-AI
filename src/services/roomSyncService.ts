import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import { doc, getFirestore, onSnapshot, setDoc, type Firestore } from 'firebase/firestore';
import type { AuthUser, RoomState } from '../types';

const FIREBASE_CONFIG_STORAGE_KEY = 'fairgrade_firebase_config';
const OAUTH_TOKEN_STORAGE_KEY = 'fairgrade_google_oauth_token';
const SIMULATED_USER_STORAGE_KEY = 'fairgrade_simulated_user';
const ROOM_CODE_STORAGE_KEY = 'fairgrade_room_code';
const ROOM_LOCAL_PREFIX = 'fairgrade_room_data_';
const BROADCAST_CHANNEL_NAME = 'fairgrade_room_sync_v1';

export interface FirebaseConfigObject {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

export const SIMULATED_GOOGLE_PROFILES: AuthUser[] = [
  {
    uid: 'sim-maya',
    displayName: 'Maya Lin',
    email: 'maya@school.edu',
    isSimulated: true,
  },
  {
    uid: 'sim-liam',
    displayName: 'Liam Chen',
    email: 'liam@school.edu',
    isSimulated: true,
  },
  {
    uid: 'sim-chloe',
    displayName: 'Chloe Park',
    email: 'chloe@school.edu',
    isSimulated: true,
  },
  {
    uid: 'sim-noah',
    displayName: 'Noah Patel',
    email: 'noah@school.edu',
    isSimulated: true,
  },
  {
    uid: 'sim-teacher',
    displayName: 'Ms. Rivera (Teacher)',
    email: 'rivera@school.edu',
    isSimulated: true,
  },
];

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedConfigKey = '';

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '');
  return cleaned || 'ROOM-101';
}

export function getSavedRoomCode(): string {
  try {
    return normalizeRoomCode(localStorage.getItem(ROOM_CODE_STORAGE_KEY) ?? 'ROOM-101');
  } catch {
    return 'ROOM-101';
  }
}

export function saveRoomCode(code: string): string {
  const normalized = normalizeRoomCode(code);
  try {
    localStorage.setItem(ROOM_CODE_STORAGE_KEY, normalized);
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function getEnvFirebaseConfigRaw(): string {
  return (import.meta.env.VITE_FIREBASE_CONFIG as string | undefined)?.trim() ?? '';
}

export function getStoredFirebaseConfigRaw(): string {
  try {
    return localStorage.getItem(FIREBASE_CONFIG_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function getEffectiveFirebaseConfigRaw(): string {
  return getStoredFirebaseConfigRaw() || getEnvFirebaseConfigRaw();
}

export function getFirebaseConfigSource(): 'localStorage' | 'env' | 'none' {
  if (getStoredFirebaseConfigRaw()) return 'localStorage';
  if (getEnvFirebaseConfigRaw()) return 'env';
  return 'none';
}

export function parseFirebaseConfig(raw: string): FirebaseConfigObject | null {
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FirebaseConfigObject>;
    if (parsed && typeof parsed.apiKey === 'string' && typeof parsed.projectId === 'string') {
      return parsed as FirebaseConfigObject;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveFirebaseConfigRaw(raw: string): { ok: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    localStorage.removeItem(FIREBASE_CONFIG_STORAGE_KEY);
    cachedApp = null;
    cachedAuth = null;
    cachedDb = null;
    cachedConfigKey = '';
    return { ok: true };
  }
  const parsed = parseFirebaseConfig(trimmed);
  if (!parsed) {
    return {
      ok: false,
      error: 'Invalid JSON. Provide a Firebase config object containing at least "apiKey" and "projectId".',
    };
  }
  localStorage.setItem(FIREBASE_CONFIG_STORAGE_KEY, JSON.stringify(parsed, null, 2));
  cachedApp = null;
  cachedAuth = null;
  cachedDb = null;
  cachedConfigKey = '';
  return { ok: true };
}

export function clearFirebaseConfig(): void {
  localStorage.removeItem(FIREBASE_CONFIG_STORAGE_KEY);
  cachedApp = null;
  cachedAuth = null;
  cachedDb = null;
  cachedConfigKey = '';
}

function getFirebaseClients(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  const raw = getEffectiveFirebaseConfigRaw();
  const parsed = parseFirebaseConfig(raw);
  if (!parsed) return null;

  const signature = `${parsed.projectId}:${parsed.apiKey}`;
  if (cachedApp && cachedAuth && cachedDb && cachedConfigKey === signature) {
    return { app: cachedApp, auth: cachedAuth, db: cachedDb };
  }

  try {
    const appName = `fairgrade-${parsed.projectId}`;
    const existing = getApps().find((a) => a.name === appName);
    const app = existing ?? initializeApp(parsed, appName);
    const auth = getAuth(app);
    const db = getFirestore(app);
    cachedApp = app;
    cachedAuth = auth;
    cachedDb = db;
    cachedConfigKey = signature;
    return { app, auth, db };
  } catch {
    return null;
  }
}

export function isFirebaseConfigured(): boolean {
  return parseFirebaseConfig(getEffectiveFirebaseConfigRaw()) !== null;
}

export function getGoogleOAuthToken(): string {
  try {
    return sessionStorage.getItem(OAUTH_TOKEN_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveGoogleOAuthToken(token: string): void {
  try {
    if (token) {
      sessionStorage.setItem(OAUTH_TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(OAUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function getSimulatedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(SIMULATED_USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setSimulatedUser(user: AuthUser | null): void {
  try {
    if (user) {
      localStorage.setItem(SIMULATED_USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(SIMULATED_USER_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export async function signInWithGoogleAccount(): Promise<{
  user: AuthUser | null;
  oauthToken?: string;
  error?: string;
}> {
  const clients = getFirebaseClients();
  if (!clients) {
    // Fallback: pick default simulated user so app never blocks
    const simUser = getSimulatedUser() ?? SIMULATED_GOOGLE_PROFILES[0];
    setSimulatedUser(simUser);
    return { user: simUser };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/drive.readonly');
    provider.addScope('https://www.googleapis.com/auth/drive.activity.readonly');
    provider.addScope('https://www.googleapis.com/auth/presentations.readonly');
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(clients.auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const oauthToken = credential?.accessToken ?? '';
    if (oauthToken) {
      saveGoogleOAuthToken(oauthToken);
    }

    const user: AuthUser = {
      uid: result.user.uid,
      displayName: result.user.displayName ?? result.user.email ?? 'Google User',
      email: result.user.email ?? '',
      photoURL: result.user.photoURL ?? undefined,
      isSimulated: false,
    };

    return { user, oauthToken };
  } catch (err) {
    return {
      user: null,
      error: err instanceof Error ? err.message : 'Google Sign-In failed',
    };
  }
}

export async function signOutAccount(): Promise<void> {
  saveGoogleOAuthToken('');
  setSimulatedUser(null);
  const clients = getFirebaseClients();
  if (clients) {
    try {
      await signOut(clients.auth);
    } catch {
      // ignore
    }
  }
}

export function subscribeToAuth(callback: (user: AuthUser | null) => void): () => void {
  const clients = getFirebaseClients();
  if (!clients) {
    callback(getSimulatedUser());
    return () => {};
  }

  return onAuthStateChanged(clients.auth, (fbUser) => {
    if (fbUser) {
      callback({
        uid: fbUser.uid,
        displayName: fbUser.displayName ?? fbUser.email ?? 'Google User',
        email: fbUser.email ?? '',
        photoURL: fbUser.photoURL ?? undefined,
        isSimulated: false,
      });
    } else {
      callback(getSimulatedUser());
    }
  });
}

function getLocalRoomKey(roomCode: string): string {
  return `${ROOM_LOCAL_PREFIX}${normalizeRoomCode(roomCode)}`;
}

export function readLocalRoomState(roomCode: string): RoomState | null {
  try {
    const raw = localStorage.getItem(getLocalRoomKey(roomCode));
    if (!raw) return null;
    return JSON.parse(raw) as RoomState;
  } catch {
    return null;
  }
}

/**
 * Keeps Firestore documents safely under the 1 MiB limit by trimming large raw base64 blobs
 * while preserving `proofAudit`, filenames, links, and compact SVG/thumbnails.
 */
function sanitizeForFirestore(room: RoomState): RoomState {
  return {
    ...room,
    checkIns: room.checkIns.map((ci) => {
      const fileLen = (ci.proof.fileBase64?.length ?? 0) + (ci.proof.fileDataUrl?.length ?? 0);
      if (fileLen <= 180_000) return ci;
      return {
        ...ci,
        proof: {
          ...ci.proof,
          fileBase64: undefined,
          fileDataUrl: undefined,
          imageUrl:
            ci.proof.imageUrl && ci.proof.imageUrl.length <= 180_000
              ? ci.proof.imageUrl
              : undefined,
        },
      };
    }),
  };
}

export function subscribeToRoom(
  roomCode: string,
  onUpdate: (state: RoomState) => void,
  onSyncMode: (mode: 'firestore' | 'local') => void,
): () => void {
  const normalized = normalizeRoomCode(roomCode);
  const clients = getFirebaseClients();

  if (clients) {
    onSyncMode('firestore');
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as RoomState;
          try {
            localStorage.setItem(getLocalRoomKey(normalized), JSON.stringify(data));
          } catch {
            // ignore quota errors
          }
          onUpdate(data);
        }
      },
      () => {
        // Fallback silently to local if Firestore rules reject unauthenticated reads
        onSyncMode('local');
      },
    );
    return unsub;
  }

  onSyncMode('local');

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<{ roomCode: string; state: RoomState }>) => {
      if (event.data?.roomCode === normalized && event.data.state) {
        onUpdate(event.data.state);
      }
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === getLocalRoomKey(normalized) && event.newValue) {
      try {
        onUpdate(JSON.parse(event.newValue) as RoomState);
      } catch {
        // ignore parse errors
      }
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    channel?.close();
    window.removeEventListener('storage', handleStorage);
  };
}

export async function publishRoomState(state: RoomState): Promise<void> {
  const normalized = normalizeRoomCode(state.roomCode);
  const payload: RoomState = {
    ...state,
    roomCode: normalized,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(getLocalRoomKey(normalized), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage({ roomCode: normalized, state: payload });
      channel.close();
    } catch {
      // ignore
    }
  }

  const clients = getFirebaseClients();
  if (clients) {
    try {
      const ref = doc(clients.db, 'fairgrade_rooms', normalized);
      await setDoc(ref, sanitizeForFirestore(payload));
    } catch {
      // Keep local sync active even if Firestore permissions fail
    }
  }
}
