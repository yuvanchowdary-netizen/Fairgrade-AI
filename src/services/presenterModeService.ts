const PRESENTER_STORAGE_KEY = 'fairgrade_presenter_device_v1';
const DEFAULT_PRESENTER_KEY = 'YUVAN-DEMO-2026';

export function getExpectedPresenterKey(): string {
  const fromEnv = (import.meta.env.VITE_PRESENTER_KEY as string | undefined)?.trim();
  return fromEnv || DEFAULT_PRESENTER_KEY;
}

export function isLocalhostDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function isPresenterDeviceUnlocked(): boolean {
  if (isLocalhostDevice()) return true;
  try {
    return localStorage.getItem(PRESENTER_STORAGE_KEY) === 'unlocked';
  } catch {
    return false;
  }
}

export function unlockPresenterDevice(passcode: string): boolean {
  const expected = getExpectedPresenterKey();
  if (passcode.trim().toUpperCase() !== expected.toUpperCase()) {
    return false;
  }
  try {
    localStorage.setItem(PRESENTER_STORAGE_KEY, 'unlocked');
  } catch {
    // Ignore storage errors.
  }
  return true;
}

export function lockPresenterDevice(): void {
  try {
    localStorage.removeItem(PRESENTER_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Inspects `?presenter=<KEY>` once on startup, persists the device-local flag if valid,
 * and strips the secret query parameter from the URL bar so it never leaks while screen-sharing.
 */
export function hydratePresenterModeFromUrl(): {
  unlocked: boolean;
  justChanged: 'unlocked' | 'locked' | null;
} {
  if (typeof window === 'undefined') {
    return { unlocked: false, justChanged: null };
  }

  let justChanged: 'unlocked' | 'locked' | null = null;

  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get('presenter');
    if (param !== null) {
      if (param.trim().toLowerCase() === 'lock' || param.trim().toLowerCase() === 'off') {
        lockPresenterDevice();
        justChanged = 'locked';
      } else if (unlockPresenterDevice(param)) {
        justChanged = 'unlocked';
      }
      url.searchParams.delete('presenter');
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // Ignore URL parsing errors.
  }

  return {
    unlocked: isPresenterDeviceUnlocked(),
    justChanged,
  };
}
