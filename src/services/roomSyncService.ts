import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import {
  SAMPLE_PROJECT_NAME,
  SAMPLE_SLIDES_URL,
  createSampleCheckIns,
  createSampleSlideActivity,
  createSampleStudents,
} from '../data/sampleClass';
import type {
  AccountRole,
  AuthUser,
  CheckIn,
  RoomState,
  SlideActivitySummary,
  Student,
  StudentRole,
  TeacherOverride,
} from '../types';
import { ROLE_STYLES } from '../utils/roleStyles';
import { CLASSROOM_SCOPES } from './classroomService';

const FIREBASE_CONFIG_STORAGE_KEY = 'fairgrade_firebase_config';
const GOOGLE_CLIENT_ID_STORAGE_KEY = 'fairgrade_google_client_id';
const OAUTH_TOKEN_STORAGE_KEY = 'fairgrade_google_oauth_token';
const OAUTH_SCOPES_STORAGE_KEY = 'fairgrade_google_oauth_scopes';
const OAUTH_EXPIRES_AT_STORAGE_KEY = 'fairgrade_google_oauth_expires_at';
const AUTH_SESSION_STORAGE_KEY = 'fairgrade_auth_session_v2';
const ACCOUNT_ROLES_STORAGE_KEY = 'fairgrade_account_roles_v1';
const ROOM_INDEX_STORAGE_KEY = 'fairgrade_room_index_v1';
const STUDENT_ROOMS_STORAGE_KEY = 'fairgrade_student_rooms_v1';
const ROOM_LOCAL_PREFIX = 'fairgrade_room_data_';
const BROADCAST_CHANNEL_NAME = 'fairgrade_room_sync_v2';
const LOCAL_ROOMS_EVENT = 'fairgrade-rooms-updated';

export const BASE_GOOGLE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/presentations.readonly',
] as const;

export interface FirebaseConfigObject {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

export const DEMO_GOOGLE_PROFILES: AuthUser[] = [
  {
    uid: 'demo-teacher-rivera',
    displayName: 'Ms. Elena Rivera',
    email: 'rivera@school.edu',
    isSimulated: true,
    provider: 'demo',
    accountRole: 'teacher',
  },
  {
    uid: 'demo-maya',
    displayName: 'Maya Lin',
    email: 'maya@school.edu',
    isSimulated: true,
    provider: 'demo',
    accountRole: 'student',
  },
  {
    uid: 'demo-liam',
    displayName: 'Liam Chen',
    email: 'liam@school.edu',
    isSimulated: true,
    provider: 'demo',
    accountRole: 'student',
  },
  {
    uid: 'demo-chloe',
    displayName: 'Chloe Park',
    email: 'chloe@school.edu',
    isSimulated: true,
    provider: 'demo',
    accountRole: 'student',
  },
  {
    uid: 'demo-noah',
    displayName: 'Noah Patel',
    email: 'noah@school.edu',
    isSimulated: true,
    provider: 'demo',
    accountRole: 'student',
  },
];

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: string;
    scope?: string;
    include_granted_scopes?: boolean;
  }) => void;
}

interface GoogleIdentityGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        include_granted_scopes?: boolean;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (error: { type?: string; message?: string }) => void;
      }) => GisTokenClient;
    };
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedConfigKey = '';
let gisLoaderPromise: Promise<boolean> | null = null;

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '');
}

export function generateRoomCode(projectTitle?: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const words = (projectTitle ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const prefix = (words[0]?.slice(0, 4) || 'PROJ').replace(/[^A-Z]/g, 'P');
  let suffix = '';
  for (let i = 0; i < 3; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${prefix}-${suffix}`;
}

export function getEnvGoogleClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
}

export function getStoredGoogleClientId(): string {
  try {
    return localStorage.getItem(GOOGLE_CLIENT_ID_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function getEffectiveGoogleClientId(): string {
  return getStoredGoogleClientId() || getEnvGoogleClientId();
}

export function getGoogleClientIdSource(): 'localStorage' | 'env' | 'none' {
  if (getStoredGoogleClientId()) return 'localStorage';
  if (getEnvGoogleClientId()) return 'env';
  return 'none';
}

export function saveGoogleClientId(raw: string): { ok: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    localStorage.removeItem(GOOGLE_CLIENT_ID_STORAGE_KEY);
    return { ok: true };
  }
  if (!trimmed.endsWith('.apps.googleusercontent.com')) {
    return {
      ok: false,
      error: 'Google OAuth Client ID must end with ".apps.googleusercontent.com".',
    };
  }
  localStorage.setItem(GOOGLE_CLIENT_ID_STORAGE_KEY, trimmed);
  return { ok: true };
}

export function clearGoogleClientId(): void {
  localStorage.removeItem(GOOGLE_CLIENT_ID_STORAGE_KEY);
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

  const tryParse = (candidate: string): FirebaseConfigObject | null => {
    try {
      const parsed = JSON.parse(candidate) as Partial<FirebaseConfigObject>;
      if (parsed && typeof parsed.apiKey === 'string' && typeof parsed.projectId === 'string') {
        return parsed as FirebaseConfigObject;
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(raw.trim());
  if (direct) return direct;

  // Support pasting raw JS snippets directly from Firebase Console:
  // e.g. `const firebaseConfig = { apiKey: "...", projectId: "..." };`
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;

  const objectLiteral = raw
    .slice(start, end + 1)
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
    .replace(/,\s*([}\]])/g, '$1');

  return tryParse(objectLiteral);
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
      error:
        'Invalid JSON. Provide a Firebase config object containing at least "apiKey" and "projectId".',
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

export function isLiveGoogleAuthAvailable(): boolean {
  return isFirebaseConfigured() || Boolean(getEffectiveGoogleClientId());
}

export function getGoogleOAuthToken(): string {
  try {
    const token = sessionStorage.getItem(OAUTH_TOKEN_STORAGE_KEY)?.trim() ?? '';
    if (!token) return '';
    if (isOAuthTokenExpired()) return '';
    return token;
  } catch {
    return '';
  }
}

export function getOAuthTokenRemainingMinutes(): number | null {
  try {
    const raw = sessionStorage.getItem(OAUTH_EXPIRES_AT_STORAGE_KEY);
    if (!raw) return null;
    const expiresAt = Number(raw);
    if (!Number.isFinite(expiresAt)) return null;
    return Math.max(0, Math.floor((expiresAt - Date.now()) / 60_000));
  } catch {
    return null;
  }
}

export function isOAuthTokenExpired(): boolean {
  try {
    const raw = sessionStorage.getItem(OAUTH_EXPIRES_AT_STORAGE_KEY);
    if (!raw) return false;
    const expiresAt = Number(raw);
    if (!Number.isFinite(expiresAt)) return false;
    // Treat tokens with < 60s left as expired to avoid mid-request 401s.
    return Date.now() >= expiresAt - 60_000;
  } catch {
    return false;
  }
}

export function getGrantedGoogleScopes(): string[] {
  try {
    const raw = sessionStorage.getItem(OAUTH_SCOPES_STORAGE_KEY);
    if (!raw) return [];
    return raw
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function hasClassroomScopesGranted(): boolean {
  if (isOAuthTokenExpired()) return false;
  const granted = new Set(getGrantedGoogleScopes());
  return CLASSROOM_SCOPES.every((scope) => granted.has(scope));
}

export function saveGoogleOAuthToken(
  token: string,
  scopes?: string,
  expiresInSeconds = 3300,
): void {
  try {
    if (token) {
      sessionStorage.setItem(OAUTH_TOKEN_STORAGE_KEY, token);
      const expiresAt = Date.now() + Math.max(300, expiresInSeconds) * 1000;
      sessionStorage.setItem(OAUTH_EXPIRES_AT_STORAGE_KEY, String(expiresAt));
      if (scopes) {
        const merged = new Set([
          ...getGrantedGoogleScopes(),
          ...scopes.split(/\s+/).filter(Boolean),
        ]);
        sessionStorage.setItem(OAUTH_SCOPES_STORAGE_KEY, Array.from(merged).join(' '));
      }
    } else {
      sessionStorage.removeItem(OAUTH_TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(OAUTH_SCOPES_STORAGE_KEY);
      sessionStorage.removeItem(OAUTH_EXPIRES_AT_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted sessionStorage contexts.
  }
}

function readRoleMap(): Record<string, AccountRole> {
  try {
    const raw = localStorage.getItem(ACCOUNT_ROLES_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, AccountRole>;
  } catch {
    return {};
  }
}

export function getSavedAccountRole(uid: string): AccountRole | null {
  const role = readRoleMap()[uid];
  return role === 'teacher' || role === 'student' ? role : null;
}

export async function loadAccountRole(uid: string): Promise<AccountRole | null> {
  const localRole = getSavedAccountRole(uid);
  const clients = getFirebaseClients();
  if (!clients) return localRole;

  try {
    const snap = await getDoc(doc(clients.db, 'fairgrade_users', uid));
    if (snap.exists()) {
      const data = snap.data() as { accountRole?: AccountRole };
      if (data.accountRole === 'teacher' || data.accountRole === 'student') {
        const nextMap = { ...readRoleMap(), [uid]: data.accountRole };
        localStorage.setItem(ACCOUNT_ROLES_STORAGE_KEY, JSON.stringify(nextMap));
        return data.accountRole;
      }
    }
  } catch {
    // Fall back to localStorage role if Firestore rules restrict read.
  }

  return localRole;
}

export async function saveAccountRole(user: AuthUser, role: AccountRole): Promise<void> {
  try {
    const nextMap = { ...readRoleMap(), [user.uid]: role };
    localStorage.setItem(ACCOUNT_ROLES_STORAGE_KEY, JSON.stringify(nextMap));
  } catch {
    // Ignore storage quota errors.
  }

  const storedSession = getStoredAuthSession();
  if (storedSession && storedSession.uid === user.uid) {
    saveStoredAuthSession({ ...storedSession, accountRole: role });
  }

  const clients = getFirebaseClients();
  if (clients && !user.isSimulated) {
    try {
      await setDoc(
        doc(clients.db, 'fairgrade_users', user.uid),
        stripUndefined({
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
          accountRole: role,
          updatedAt: new Date().toISOString(),
        }),
        { merge: true },
      );
    } catch {
      // Keep local persistence active even if Firestore rules block profile writes.
    }
  }
}

export function getStoredAuthSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (!parsed?.uid || !parsed?.displayName) return null;
    const persistedRole = getSavedAccountRole(parsed.uid);
    return {
      ...parsed,
      accountRole: persistedRole ?? parsed.accountRole,
    };
  } catch {
    return null;
  }
}

export function saveStoredAuthSession(user: AuthUser | null): void {
  try {
    if (user) {
      localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
}

function loadGisScript(): Promise<boolean> {
  const win = window as Window & { google?: GoogleIdentityGlobal };
  if (win.google?.accounts?.oauth2) {
    return Promise.resolve(true);
  }
  if (gisLoaderPromise) return gisLoaderPromise;

  gisLoaderPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      gisLoaderPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return gisLoaderPromise;
}

async function requestGisAccessToken(
  clientId: string,
  scopes: readonly string[],
  prompt: '' | 'consent' | 'select_account',
): Promise<{ accessToken?: string; expiresIn?: number; scope?: string; error?: string }> {
  const loaded = await loadGisScript();
  const win = window as Window & { google?: GoogleIdentityGlobal };
  const oauth2 = win.google?.accounts?.oauth2;

  if (!loaded || !oauth2) {
    return {
      error:
        'Could not load Google Identity Services (accounts.google.com/gsi/client). Check your network or ad blocker.',
    };
  }

  return new Promise((resolve) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: scopes.join(' '),
      include_granted_scopes: true,
      callback: (response) => {
        if (response.error || !response.access_token) {
          resolve({
            error: response.error_description || response.error || 'Google authorization cancelled.',
          });
          return;
        }
        resolve({
          accessToken: response.access_token,
          expiresIn: response.expires_in,
          scope: response.scope ?? scopes.join(' '),
        });
      },
      error_callback: (err) => {
        resolve({
          error:
            err.type === 'popup_closed'
              ? 'Google sign-in popup was closed before completing.'
              : err.message || 'Google sign-in popup failed to open.',
        });
      },
    });

    client.requestAccessToken({
      prompt,
      scope: scopes.join(' '),
      include_granted_scopes: true,
    });
  });
}

async function fetchGoogleUserInfo(accessToken: string): Promise<{
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
} | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    };
    if (!data.sub) return null;
    return {
      uid: `google-${data.sub}`,
      displayName: data.name ?? data.email ?? 'Google User',
      email: data.email ?? '',
      photoURL: data.picture,
    };
  } catch {
    return null;
  }
}

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const origin = typeof window !== 'undefined' ? window.location.hostname : 'fairgrade-ai.vercel.app';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain "${origin}" is not authorized in Firebase. Add "${origin}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled in Firebase. Enable it under Firebase Console -> Authentication -> Sign-in method -> Google.';
    case 'auth/invalid-api-key':
      return 'Your Firebase apiKey looks invalid. Re-copy the web config from Firebase Console -> Project settings.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In popup was closed before completing.';
    case 'auth/network-request-failed':
      return 'Network error contacting Firebase Auth. Check your connection or ad blocker.';
    default:
      return err instanceof Error ? err.message : 'Google Sign-In failed.';
  }
}

export async function signInWithGoogleAccount(options?: {
  includeClassroomScopes?: boolean;
}): Promise<{
  user: AuthUser | null;
  oauthToken?: string;
  needsSetup?: boolean;
  error?: string;
}> {
  const scopes: string[] = [
    ...BASE_GOOGLE_SCOPES,
    ...(options?.includeClassroomScopes ? [...CLASSROOM_SCOPES] : []),
  ];

  const clients = getFirebaseClients();
  if (clients) {
    const provider = new GoogleAuthProvider();
    for (const scope of scopes) {
      if (scope !== 'openid' && scope !== 'email' && scope !== 'profile') {
        provider.addScope(scope);
      }
    }
    provider.setCustomParameters({
      prompt: options?.includeClassroomScopes ? 'consent' : 'select_account',
    });

    try {
      const result = await signInWithPopup(clients.auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const oauthToken = credential?.accessToken ?? '';
      if (oauthToken) {
        saveGoogleOAuthToken(oauthToken, scopes.join(' '));
      }

      const persistedRole = await loadAccountRole(result.user.uid);
      const user: AuthUser = {
        uid: result.user.uid,
        displayName: result.user.displayName ?? result.user.email ?? 'Google User',
        email: result.user.email ?? '',
        photoURL: result.user.photoURL ?? undefined,
        isSimulated: false,
        provider: 'firebase-google',
        accountRole: persistedRole ?? undefined,
      };
      saveStoredAuthSession(user);
      return { user, oauthToken };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(clients.auth, provider);
          return { user: null };
        } catch (redirectErr) {
          return { user: null, error: formatFirebaseAuthError(redirectErr) };
        }
      }
      return {
        user: null,
        error: formatFirebaseAuthError(err),
      };
    }
  }

  const googleClientId = getEffectiveGoogleClientId();
  if (googleClientId) {
    const tokenResult = await requestGisAccessToken(
      googleClientId,
      scopes,
      options?.includeClassroomScopes ? 'consent' : 'select_account',
    );
    if (tokenResult.error || !tokenResult.accessToken) {
      return { user: null, error: tokenResult.error ?? 'Google OAuth failed.' };
    }

    const profile = await fetchGoogleUserInfo(tokenResult.accessToken);
    if (!profile) {
      return { user: null, error: 'Signed in, but could not load your Google profile.' };
    }

    saveGoogleOAuthToken(
      tokenResult.accessToken,
      tokenResult.scope ?? scopes.join(' '),
      tokenResult.expiresIn ?? 3300,
    );
    const persistedRole = getSavedAccountRole(profile.uid);
    const user: AuthUser = {
      ...profile,
      isSimulated: false,
      provider: 'google-gis',
      accountRole: persistedRole ?? undefined,
    };
    saveStoredAuthSession(user);
    return { user, oauthToken: tokenResult.accessToken };
  }

  return {
    user: null,
    needsSetup: true,
    error:
      'Add a Google OAuth Client ID or Firebase config in Setup to enable live Google popups, or use Quick Hackathon Demo Sign-In below.',
  };
}

export async function requestGoogleClassroomAccess(options?: {
  forceConsent?: boolean;
}): Promise<{
  oauthToken?: string;
  error?: string;
}> {
  if (options?.forceConsent) {
    saveGoogleOAuthToken('');
  } else {
    const existingToken = getGoogleOAuthToken();
    if (existingToken && hasClassroomScopesGranted()) {
      return { oauthToken: existingToken };
    }
  }

  const clients = getFirebaseClients();
  if (clients) {
    const res = await signInWithGoogleAccount({ includeClassroomScopes: true });
    if (res.error || !res.oauthToken) {
      return { error: res.error ?? 'Could not authorize Google Classroom access.' };
    }
    return { oauthToken: res.oauthToken };
  }

  const googleClientId = getEffectiveGoogleClientId();
  if (googleClientId) {
    const tokenResult = await requestGisAccessToken(
      googleClientId,
      [...BASE_GOOGLE_SCOPES, ...CLASSROOM_SCOPES],
      'consent',
    );
    if (tokenResult.error || !tokenResult.accessToken) {
      return { error: tokenResult.error ?? 'Google Classroom authorization was cancelled.' };
    }
    saveGoogleOAuthToken(
      tokenResult.accessToken,
      tokenResult.scope,
      tokenResult.expiresIn ?? 3300,
    );
    return { oauthToken: tokenResult.accessToken };
  }

  return {
    error:
      'Configure a Google OAuth Client ID (or Firebase Auth) in Setup to connect live Google Classroom, or use "Load Demo Google Classroom" below.',
  };
}

export function signInWithDemoAccount(params: {
  displayName: string;
  email: string;
  presetUid?: string;
  accountRole?: AccountRole;
}): AuthUser {
  const cleanName = params.displayName.trim() || 'Demo User';
  const cleanEmail =
    params.email.trim() ||
    `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user'}@school.edu`;
  const uid =
    params.presetUid ||
    `demo-${cleanEmail.toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 32)}`;

  const persistedRole = getSavedAccountRole(uid);
  const user: AuthUser = {
    uid,
    displayName: cleanName,
    email: cleanEmail,
    isSimulated: true,
    provider: 'demo',
    accountRole: params.accountRole ?? persistedRole ?? undefined,
  };
  saveStoredAuthSession(user);
  return user;
}

export async function signOutAccount(): Promise<void> {
  saveGoogleOAuthToken('');
  saveStoredAuthSession(null);
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage({ type: 'auth-signout' });
      channel.close();
    } catch {
      // Ignore BroadcastChannel errors.
    }
  }
  const clients = getFirebaseClients();
  if (clients) {
    try {
      await signOut(clients.auth);
    } catch {
      // Ignore Firebase sign-out errors.
    }
  }
}

export function subscribeToAuth(callback: (user: AuthUser | null) => void): () => void {
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === 'auth-signout') {
        callback(null);
      }
    };
  }

  const clients = getFirebaseClients();
  if (!clients) {
    callback(getStoredAuthSession());
    return () => {
      channel?.close();
    };
  }

  void getRedirectResult(clients.auth)
    .then((result) => {
      if (!result) return;
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        saveGoogleOAuthToken(credential.accessToken, BASE_GOOGLE_SCOPES.join(' '));
      }
    })
    .catch(() => {
      // Redirect errors are surfaced on explicit sign-in attempts.
    });

  const unsubFirebase = onAuthStateChanged(clients.auth, (fbUser) => {
    if (fbUser) {
      void loadAccountRole(fbUser.uid).then((role) => {
        const user: AuthUser = {
          uid: fbUser.uid,
          displayName: fbUser.displayName ?? fbUser.email ?? 'Google User',
          email: fbUser.email ?? '',
          photoURL: fbUser.photoURL ?? undefined,
          isSimulated: false,
          provider: 'firebase-google',
          accountRole: role ?? undefined,
        };
        saveStoredAuthSession(user);
        callback(user);
      });
    } else {
      const localSession = getStoredAuthSession();
      callback(localSession?.provider === 'firebase-google' ? null : localSession);
    }
  });

  return () => {
    channel?.close();
    unsubFirebase();
  };
}

/**
 * Firestore rejects documents containing `undefined` field values at any nesting depth.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        clean[key] = stripUndefined(val);
      }
    }
    return clean as T;
  }
  return value;
}

function sanitizeForFirestore(room: RoomState): RoomState {
  const trimmed: RoomState = {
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
  return stripUndefined(trimmed);
}

function getLocalRoomKey(roomCode: string): string {
  return `${ROOM_LOCAL_PREFIX}${normalizeRoomCode(roomCode)}`;
}

function readRoomIndex(): string[] {
  try {
    const raw = localStorage.getItem(ROOM_INDEX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.map(normalizeRoomCode).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function addToRoomIndex(roomCode: string): void {
  const normalized = normalizeRoomCode(roomCode);
  if (!normalized) return;
  try {
    const existing = readRoomIndex();
    if (!existing.includes(normalized)) {
      localStorage.setItem(ROOM_INDEX_STORAGE_KEY, JSON.stringify([normalized, ...existing]));
    }
  } catch {
    // Ignore storage quota errors.
  }
}

function removeFromRoomIndex(roomCode: string): void {
  const normalized = normalizeRoomCode(roomCode);
  if (!normalized) return;
  try {
    const existing = readRoomIndex().filter((code) => code !== normalized);
    localStorage.setItem(ROOM_INDEX_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage errors.
  }
}

export function buildSampleRoomState(roomCode = 'ROOM-101'): RoomState {
  const students = createSampleStudents();
  const now = new Date().toISOString();
  return {
    roomCode: normalizeRoomCode(roomCode) || 'ROOM-101',
    projectName: SAMPLE_PROJECT_NAME,
    courseName: 'Sec 2E Integrated Science',
    teacherName: 'Ms. Elena Rivera',
    teacherEmail: 'rivera@school.edu',
    memberUids: [],
    isLocked: false,
    restrictToRoster: false,
    students,
    checkIns: createSampleCheckIns(),
    overrides: {},
    sharedDocUrl: SAMPLE_SLIDES_URL,
    slideActivity: createSampleSlideActivity(students),
    createdAt: now,
    updatedAt: now,
  };
}

export function readLocalRoomState(roomCode: string): RoomState | null {
  const normalized = normalizeRoomCode(roomCode);
  if (!normalized) return null;
  try {
    const raw = localStorage.getItem(getLocalRoomKey(normalized));
    if (!raw) return null;
    return JSON.parse(raw) as RoomState;
  } catch {
    return null;
  }
}

function writeLocalRoomState(room: RoomState): void {
  const normalized = normalizeRoomCode(room.roomCode);
  if (!normalized) return;
  const payload: RoomState = {
    ...room,
    roomCode: normalized,
    updatedAt: room.updatedAt || new Date().toISOString(),
  };

  try {
    localStorage.setItem(getLocalRoomKey(normalized), JSON.stringify(payload));
    addToRoomIndex(normalized);
  } catch {
    // Ignore storage quota errors.
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage({ type: 'room-update', roomCode: normalized, state: payload });
      channel.close();
    } catch {
      // Ignore BroadcastChannel errors.
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_ROOMS_EVENT, { detail: { roomCode: normalized } }));
  }
}

export function ensureSampleRoomExists(): RoomState {
  const existing = readLocalRoomState('ROOM-101');
  if (existing) {
    addToRoomIndex('ROOM-101');
    return existing;
  }
  const sample = buildSampleRoomState('ROOM-101');
  writeLocalRoomState(sample);
  return sample;
}

export function listLocalRooms(): RoomState[] {
  ensureSampleRoomExists();
  const codes = readRoomIndex();
  const rooms: RoomState[] = [];
  for (const code of codes) {
    const state = readLocalRoomState(code);
    if (state) rooms.push(state);
  }
  return rooms.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

function isRoomVisibleToUser(
  room: RoomState,
  user: AuthUser | null,
  role: AccountRole | null,
): boolean {
  if (!user || !role) return room.roomCode === 'ROOM-101';
  if (role === 'teacher') {
    if (room.roomCode === 'ROOM-101') return true;
    if (!room.teacherUid) return true;
    return room.teacherUid === user.uid;
  }
  const savedCodes = new Set(getStudentJoinedRoomCodes(user.uid));
  return (
    savedCodes.has(room.roomCode) ||
    Boolean(room.memberUids?.includes(user.uid)) ||
    room.students.some(
      (s) =>
        (s.uid && s.uid === user.uid) ||
        (s.email && user.email && s.email.toLowerCase() === user.email.toLowerCase()),
    )
  );
}

export function subscribeToRoomDirectory(
  user: AuthUser | null,
  role: AccountRole | null,
  onRooms: (rooms: RoomState[]) => void,
): () => void {
  const emitLocal = () => {
    const scoped = listLocalRooms().filter((room) => isRoomVisibleToUser(room, user, role));
    onRooms(scoped);
  };
  emitLocal();

  const clients = getFirebaseClients();
  let unsubFirestore: (() => void) | null = null;
  if (clients && user && role && !user.isSimulated) {
    const roomsRef = collection(clients.db, 'fairgrade_rooms');
    const tenantQuery =
      role === 'teacher'
        ? query(roomsRef, where('teacherUid', '==', user.uid))
        : query(roomsRef, where('memberUids', 'array-contains', user.uid));

    unsubFirestore = onSnapshot(
      tenantQuery,
      (snapshot) => {
        const merged = new Map<string, RoomState>();
        for (const localRoom of listLocalRooms()) {
          if (isRoomVisibleToUser(localRoom, user, role)) {
            merged.set(localRoom.roomCode, localRoom);
          }
        }
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as RoomState;
          if (data?.roomCode) {
            const norm = normalizeRoomCode(data.roomCode);
            merged.set(norm, data);
            try {
              localStorage.setItem(getLocalRoomKey(norm), JSON.stringify(data));
              addToRoomIndex(norm);
            } catch {
              // Ignore storage quota errors.
            }
          }
        });
        onRooms(
          Array.from(merged.values()).sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          ),
        );
      },
      () => {
        emitLocal();
      },
    );
  }

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = () => emitLocal();
  }

  const onStorage = (event: StorageEvent) => {
    if (
      event.key === ROOM_INDEX_STORAGE_KEY ||
      (event.key && event.key.startsWith(ROOM_LOCAL_PREFIX))
    ) {
      emitLocal();
    }
  };
  const onLocalUpdate = () => emitLocal();
  window.addEventListener('storage', onStorage);
  window.addEventListener(LOCAL_ROOMS_EVENT, onLocalUpdate);

  return () => {
    unsubFirestore?.();
    channel?.close();
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(LOCAL_ROOMS_EVENT, onLocalUpdate);
  };
}

export async function findRoomByCode(rawCode: string): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(rawCode);
  if (!normalized) return null;

  const clients = getFirebaseClients();
  if (clients) {
    try {
      const snap = await getDoc(doc(clients.db, 'fairgrade_rooms', normalized));
      if (snap.exists()) {
        const data = snap.data() as RoomState;
        writeLocalRoomState(data);
        return data;
      }
    } catch {
      // Fall back to local lookup if Firestore read fails.
    }
  }

  const local = readLocalRoomState(normalized);
  if (local) return local;

  if (normalized === 'ROOM-101') {
    return ensureSampleRoomExists();
  }

  return null;
}

export async function publishRoomState(state: RoomState): Promise<RoomState> {
  const normalized = normalizeRoomCode(state.roomCode) || generateRoomCode(state.projectName);
  const payload: RoomState = {
    ...state,
    roomCode: normalized,
    updatedAt: new Date().toISOString(),
  };

  writeLocalRoomState(payload);

  const clients = getFirebaseClients();
  if (clients) {
    try {
      await setDoc(doc(clients.db, 'fairgrade_rooms', normalized), sanitizeForFirestore(payload));
    } catch {
      // Keep local sync active if Firestore permissions fail.
    }
  }
  return payload;
}

export async function createProjectRoom(params: {
  projectName: string;
  teacher: AuthUser;
  roomCode?: string;
  courseName?: string;
  classroomCourseId?: string;
  classroomCourseWorkId?: string;
  sharedDocUrl?: string;
  initialStudents?: Student[];
  initialSlideActivity?: SlideActivitySummary | null;
}): Promise<RoomState> {
  const normalizedCode =
    normalizeRoomCode(params.roomCode ?? '') || generateRoomCode(params.projectName);
  const now = new Date().toISOString();

  const room: RoomState = {
    roomCode: normalizedCode,
    projectName: params.projectName.trim() || 'Untitled Group Project',
    courseName: params.courseName?.trim() || undefined,
    classroomCourseId: params.classroomCourseId,
    classroomCourseWorkId: params.classroomCourseWorkId,
    teacherUid: params.teacher.uid,
    teacherName: params.teacher.displayName,
    teacherEmail: params.teacher.email,
    memberUids: [],
    isLocked: false,
    restrictToRoster: false,
    students: params.initialStudents ?? [],
    checkIns: [],
    overrides: {},
    sharedDocUrl: params.sharedDocUrl?.trim() ?? '',
    slideActivity: params.initialSlideActivity ?? null,
    createdAt: now,
    updatedAt: now,
  };

  return publishRoomState(room);
}

export async function updateRoomAccessSettings(
  roomCode: string,
  settings: { isLocked?: boolean; restrictToRoster?: boolean },
): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(roomCode);
  const current = readLocalRoomState(normalized);
  if (!current) return null;

  const applySettings = (base: RoomState): RoomState => ({
    ...base,
    isLocked: settings.isLocked !== undefined ? settings.isLocked : base.isLocked,
    restrictToRoster:
      settings.restrictToRoster !== undefined ? settings.restrictToRoster : base.restrictToRoster,
    updatedAt: new Date().toISOString(),
  });

  const nextLocal = applySettings(current);
  writeLocalRoomState(nextLocal);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : current;
        const nextRoom = applySettings(base);
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return nextRoom;
      });
      writeLocalRoomState(committed);
      return committed;
    } catch {
      return nextLocal;
    }
  }

  return nextLocal;
}

export async function deleteProjectRoom(roomCode: string): Promise<void> {
  const normalized = normalizeRoomCode(roomCode);
  if (!normalized || normalized === 'ROOM-101') return;

  try {
    localStorage.removeItem(getLocalRoomKey(normalized));
    removeFromRoomIndex(normalized);
  } catch {
    // Ignore storage errors.
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage({ type: 'room-delete', roomCode: normalized });
      channel.close();
    } catch {
      // Ignore channel errors.
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_ROOMS_EVENT, { detail: { roomCode: normalized } }));
  }

  const clients = getFirebaseClients();
  if (clients) {
    try {
      await deleteDoc(doc(clients.db, 'fairgrade_rooms', normalized));
    } catch {
      // Local deletion already succeeded.
    }
  }
}

function readStudentRoomsMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(STUDENT_ROOMS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, string[]>;
  } catch {
    return {};
  }
}

export function getStudentJoinedRoomCodes(uid: string): string[] {
  return readStudentRoomsMap()[uid] ?? [];
}

export function recordStudentJoinedRoom(uid: string, roomCode: string): void {
  const normalized = normalizeRoomCode(roomCode);
  if (!normalized) return;
  try {
    const map = readStudentRoomsMap();
    const current = map[uid] ?? [];
    const updated = [normalized, ...current.filter((code) => code !== normalized)];
    localStorage.setItem(STUDENT_ROOMS_STORAGE_KEY, JSON.stringify({ ...map, [uid]: updated }));
  } catch {
    // Ignore storage quota errors.
  }
}

function mergeStudentIntoList(
  students: Student[],
  user: AuthUser,
  role: StudentRole,
): { students: Student[]; student: Student } {
  const existingIndex = students.findIndex(
    (s) =>
      (s.uid && s.uid === user.uid) ||
      (s.email && user.email && s.email.toLowerCase() === user.email.toLowerCase()),
  );

  if (existingIndex >= 0) {
    const existing = students[existingIndex];
    const updated: Student = {
      ...existing,
      name: user.displayName || existing.name,
      email: user.email || existing.email,
      uid: user.uid,
      role,
      avatarColor: ROLE_STYLES[role].avatarBg,
    };
    const nextList = [...students];
    nextList[existingIndex] = updated;
    return { students: nextList, student: updated };
  }

  const created: Student = {
    id: `stu-${user.uid.slice(0, 12)}-${Date.now().toString(36)}`,
    uid: user.uid,
    name: user.displayName,
    email: user.email,
    role,
    avatarColor: ROLE_STYLES[role].avatarBg,
    joinedAt: new Date().toISOString(),
  };

  return { students: [...students, created], student: created };
}

function isAlreadyEnrolledInRoom(room: RoomState, user: AuthUser): boolean {
  return (
    Boolean(room.memberUids?.includes(user.uid)) ||
    room.students.some(
      (s) =>
        (s.uid && s.uid === user.uid) ||
        (s.email && user.email && s.email.toLowerCase() === user.email.toLowerCase()),
    )
  );
}

function addMemberUid(existing: string[] | undefined, uid: string): string[] {
  const set = new Set(existing ?? []);
  set.add(uid);
  return Array.from(set);
}

export async function joinRoomAsStudent(params: {
  roomCode: string;
  user: AuthUser;
  role: StudentRole;
}): Promise<{ room?: RoomState; student?: Student; error?: string }> {
  const normalized = normalizeRoomCode(params.roomCode);
  if (!normalized) {
    return { error: 'Enter a valid Room Code from your teacher.' };
  }

  const existing = await findRoomByCode(normalized);
  if (!existing) {
    return {
      error: `Project room "${normalized}" was not found. Double-check the code with your teacher, or try demo room ROOM-101.`,
    };
  }

  const alreadyEnrolled = isAlreadyEnrolledInRoom(existing, params.user);
  if (existing.isLocked && !alreadyEnrolled) {
    return {
      error: `Project room "${normalized}" is currently locked by your teacher. Ask them to unlock joining or add your email to the roster.`,
    };
  }

  if (existing.restrictToRoster && !alreadyEnrolled) {
    return {
      error: `Project room "${normalized}" only allows pre-enrolled Classroom roster members (${params.user.email} is not on the roster).`,
    };
  }

  const mergedLocal = mergeStudentIntoList(existing.students, params.user, params.role);
  const nextLocal: RoomState = {
    ...existing,
    memberUids: addMemberUid(existing.memberUids, params.user.uid),
    students: mergedLocal.students,
    updatedAt: new Date().toISOString(),
  };
  writeLocalRoomState(nextLocal);
  recordStudentJoinedRoom(params.user.uid, normalized);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : existing;
        const enrolled = isAlreadyEnrolledInRoom(base, params.user);
        if (base.isLocked && !enrolled) {
          throw new Error('ROOM_LOCKED');
        }
        if (base.restrictToRoster && !enrolled) {
          throw new Error('ROSTER_ONLY');
        }
        const merged = mergeStudentIntoList(base.students, params.user, params.role);
        const nextRoom: RoomState = {
          ...base,
          memberUids: addMemberUid(base.memberUids, params.user.uid),
          students: merged.students,
          updatedAt: new Date().toISOString(),
        };
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return { room: nextRoom, student: merged.student };
      });
      writeLocalRoomState(committed.room);
      return committed;
    } catch (err) {
      if (err instanceof Error && err.message === 'ROOM_LOCKED') {
        return { error: `Project room "${normalized}" was locked by your teacher.` };
      }
      if (err instanceof Error && err.message === 'ROSTER_ONLY') {
        return { error: `Project room "${normalized}" is restricted to pre-enrolled students.` };
      }
      // Local state already succeeded; return it so demo mode is never blocked.
    }
  }

  return { room: nextLocal, student: mergedLocal.student };
}

export async function appendCheckInToRoom(
  roomCode: string,
  checkIn: CheckIn,
): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(roomCode);
  const current = readLocalRoomState(normalized);
  if (!current) return null;

  const mergeCheckIns = (list: CheckIn[]): CheckIn[] => {
    if (list.some((item) => item.id === checkIn.id)) return list;
    return [...list, checkIn];
  };

  const nextLocal: RoomState = {
    ...current,
    checkIns: mergeCheckIns(current.checkIns),
    updatedAt: new Date().toISOString(),
  };
  writeLocalRoomState(nextLocal);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : current;
        const nextRoom: RoomState = {
          ...base,
          checkIns: mergeCheckIns(base.checkIns),
          updatedAt: new Date().toISOString(),
        };
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return nextRoom;
      });
      writeLocalRoomState(committed);
      return committed;
    } catch {
      return nextLocal;
    }
  }

  return nextLocal;
}

export async function updateRoomStudentRole(
  roomCode: string,
  studentId: string,
  role: StudentRole,
): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(roomCode);
  const current = readLocalRoomState(normalized);
  if (!current) return null;

  const updateList = (list: Student[]): Student[] =>
    list.map((s) =>
      s.id === studentId ? { ...s, role, avatarColor: ROLE_STYLES[role].avatarBg } : s,
    );

  const nextLocal: RoomState = {
    ...current,
    students: updateList(current.students),
    updatedAt: new Date().toISOString(),
  };
  writeLocalRoomState(nextLocal);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : current;
        const nextRoom: RoomState = {
          ...base,
          students: updateList(base.students),
          updatedAt: new Date().toISOString(),
        };
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return nextRoom;
      });
      writeLocalRoomState(committed);
      return committed;
    } catch {
      return nextLocal;
    }
  }

  return nextLocal;
}

export async function addManualStudentToRoom(
  roomCode: string,
  student: Student,
): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(roomCode);
  const current = readLocalRoomState(normalized);
  if (!current) return null;

  const nextLocal: RoomState = {
    ...current,
    students: [...current.students, student],
    updatedAt: new Date().toISOString(),
  };
  writeLocalRoomState(nextLocal);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : current;
        const exists = base.students.some((s) => s.id === student.id);
        const nextRoom: RoomState = {
          ...base,
          students: exists ? base.students : [...base.students, student],
          updatedAt: new Date().toISOString(),
        };
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return nextRoom;
      });
      writeLocalRoomState(committed);
      return committed;
    } catch {
      return nextLocal;
    }
  }

  return nextLocal;
}

export async function removeStudentFromRoom(
  roomCode: string,
  studentId: string,
): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(roomCode);
  const current = readLocalRoomState(normalized);
  if (!current) return null;

  const nextLocal: RoomState = {
    ...current,
    students: current.students.filter((s) => s.id !== studentId),
    updatedAt: new Date().toISOString(),
  };
  writeLocalRoomState(nextLocal);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : current;
        const nextRoom: RoomState = {
          ...base,
          students: base.students.filter((s) => s.id !== studentId),
          updatedAt: new Date().toISOString(),
        };
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return nextRoom;
      });
      writeLocalRoomState(committed);
      return committed;
    } catch {
      return nextLocal;
    }
  }

  return nextLocal;
}

export async function updateRoomTeacherOverride(
  roomCode: string,
  studentId: string,
  override: TeacherOverride | null,
): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(roomCode);
  const current = readLocalRoomState(normalized);
  if (!current) return null;

  const applyOverride = (
    overrides: Record<string, TeacherOverride>,
  ): Record<string, TeacherOverride> => {
    const copy = { ...overrides };
    if (override) {
      copy[studentId] = override;
    } else {
      delete copy[studentId];
    }
    return copy;
  };

  const nextLocal: RoomState = {
    ...current,
    overrides: applyOverride(current.overrides),
    updatedAt: new Date().toISOString(),
  };
  writeLocalRoomState(nextLocal);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : current;
        const nextRoom: RoomState = {
          ...base,
          overrides: applyOverride(base.overrides),
          updatedAt: new Date().toISOString(),
        };
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return nextRoom;
      });
      writeLocalRoomState(committed);
      return committed;
    } catch {
      return nextLocal;
    }
  }

  return nextLocal;
}

export async function updateRoomSharedDoc(
  roomCode: string,
  patch: { sharedDocUrl?: string; slideActivity?: SlideActivitySummary | null },
): Promise<RoomState | null> {
  const normalized = normalizeRoomCode(roomCode);
  const current = readLocalRoomState(normalized);
  if (!current) return null;

  const applyPatch = (base: RoomState): RoomState => ({
    ...base,
    sharedDocUrl: patch.sharedDocUrl !== undefined ? patch.sharedDocUrl : base.sharedDocUrl,
    slideActivity: patch.slideActivity !== undefined ? patch.slideActivity : base.slideActivity,
    updatedAt: new Date().toISOString(),
  });

  const nextLocal = applyPatch(current);
  writeLocalRoomState(nextLocal);

  const clients = getFirebaseClients();
  if (clients) {
    const ref = doc(clients.db, 'fairgrade_rooms', normalized);
    try {
      const committed = await runTransaction(clients.db, async (tx) => {
        const snap = await tx.get(ref);
        const base = snap.exists() ? (snap.data() as RoomState) : current;
        const nextRoom = applyPatch(base);
        tx.set(ref, sanitizeForFirestore(nextRoom));
        return nextRoom;
      });
      writeLocalRoomState(committed);
      return committed;
    } catch {
      return nextLocal;
    }
  }

  return nextLocal;
}

export function subscribeToRoom(
  roomCode: string,
  onUpdate: (state: RoomState) => void,
  onSyncMode: (mode: 'firestore' | 'local') => void,
): () => void {
  const normalized = normalizeRoomCode(roomCode);
  if (!normalized) return () => {};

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
            addToRoomIndex(normalized);
          } catch {
            // Ignore quota errors.
          }
          onUpdate(data);
        }
      },
      () => {
        onSyncMode('local');
      },
    );
    return unsub;
  }

  onSyncMode('local');

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<{ roomCode?: string; state?: RoomState }>) => {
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
        // Ignore parse errors.
      }
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    channel?.close();
    window.removeEventListener('storage', handleStorage);
  };
}
