import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Cloud, Copy, Radio, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  clearFirebaseConfig,
  clearGoogleClientId,
  getEnvFirebaseConfigRaw,
  getEnvGoogleClientId,
  getFirebaseConfigSource,
  getGoogleClientIdSource,
  getStoredFirebaseConfigRaw,
  getStoredGoogleClientId,
  saveFirebaseConfigRaw,
  saveGoogleClientId,
} from '../services/roomSyncService';

interface CloudSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigChanged: () => void;
}

const SAMPLE_CONFIG_PLACEHOLDER = `{
  "apiKey": "AIza...",
  "authDomain": "your-app.firebaseapp.com",
  "projectId": "your-project-id",
  "appId": "1:123456:web:abcdef"
}`;

export function CloudSetupModal({ isOpen, onClose, onConfigChanged }: CloudSetupModalProps) {
  const [googleClientId, setGoogleClientId] = useState('');
  const [rawFirebaseJson, setRawFirebaseJson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setGoogleClientId(getStoredGoogleClientId());
      setRawFirebaseJson(getStoredFirebaseConfigRaw());
      setError(null);
      setSavedNotice(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const fbSource = getFirebaseConfigSource();
  const gisSource = getGoogleClientIdSource();
  const hasEnvFirebase = Boolean(getEnvFirebaseConfigRaw());
  const hasEnvClientId = Boolean(getEnvGoogleClientId());
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://fairgrade-ai.vercel.app';

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      setCopiedOrigin(true);
      setTimeout(() => setCopiedOrigin(false), 1800);
    } catch {
      // Ignore clipboard denials.
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const gisRes = saveGoogleClientId(googleClientId);
    if (!gisRes.ok) {
      setError(gisRes.error ?? 'Invalid Google OAuth Client ID.');
      return;
    }

    const fbRes = saveFirebaseConfigRaw(rawFirebaseJson);
    if (!fbRes.ok) {
      setError(fbRes.error ?? 'Invalid Firebase configuration JSON.');
      return;
    }

    setError(null);
    onConfigChanged();
    setSavedNotice(true);
    setTimeout(() => {
      onClose();
    }, 550);
  };

  const handleClearAll = () => {
    clearGoogleClientId();
    clearFirebaseConfig();
    setGoogleClientId('');
    setRawFirebaseJson('');
    setError(null);
    onConfigChanged();
  };

  const hasAnyStored = Boolean(getStoredGoogleClientId() || getStoredFirebaseConfigRaw());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-setup-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 id="cloud-setup-modal-title" className="text-base font-bold text-slate-900">
                Google Sign-In, Classroom &amp; Cloud Setup
              </h2>
              <p className="text-xs text-slate-500">
                Connect live Google OAuth (Classroom + Slides) and optional Firestore room sync
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status Banner */}
        <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-800">Authorized JavaScript Origin / Domain:</span>
            <button
              type="button"
              onClick={() => void handleCopyOrigin()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              <span>{origin}</span>
              {copiedOrigin ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Add this exact origin under Google Cloud Console → Credentials → OAuth 2.0 Web Client
            (and Firebase → Authentication → Authorized domains if using Firebase). Enable{' '}
            <strong>Google Classroom API</strong>, <strong>Google Drive API</strong>, and{' '}
            <strong>Google Slides API</strong>.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                gisSource !== 'none' || fbSource !== 'none'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {gisSource !== 'none' || fbSource !== 'none' ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <Radio className="h-3 w-3" />
              )}
              {fbSource !== 'none'
                ? `Firebase Auth + Firestore (${fbSource})`
                : gisSource !== 'none'
                  ? `Google OAuth GIS (${gisSource})`
                  : 'Demo Mode (no OAuth configured)'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          {/* Option 1: Free Google OAuth Client ID */}
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              <label
                htmlFor="google-client-id-input"
                className="text-xs font-bold text-slate-900"
              >
                Option A: Google OAuth 2.0 Web Client ID (No Firebase needed)
              </label>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Enables real Google Sign-In popups, Google Classroom course/submission reading, and
              Google Slides revision tracking directly in the browser.
            </p>
            <input
              id="google-client-id-input"
              type="text"
              value={googleClientId}
              onChange={(e) => {
                setGoogleClientId(e.target.value);
                setError(null);
              }}
              placeholder="1234567890-abcdef.apps.googleusercontent.com"
              className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            {hasEnvClientId && (
              <p className="mt-1 text-[11px] text-slate-500">
                Leave blank to use <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> from
                environment variables.
              </p>
            )}
          </div>

          {/* Option 2: Firebase Web Config */}
          <div className="rounded-xl border border-slate-200 p-3.5">
            <label
              htmlFor="firebase-config-textarea"
              className="block text-xs font-bold text-slate-900"
            >
              Option B: Firebase Web Config JSON (Adds Cross-Device Room Sync)
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Syncs project rooms, student joins, check-ins, and grades live across teacher and
              student devices via Cloud Firestore.
            </p>
            <textarea
              id="firebase-config-textarea"
              rows={5}
              value={rawFirebaseJson}
              onChange={(e) => {
                setRawFirebaseJson(e.target.value);
                setError(null);
              }}
              placeholder={SAMPLE_CONFIG_PLACEHOLDER}
              className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            {hasEnvFirebase && (
              <p className="mt-1 text-[11px] text-slate-500">
                Leave blank to use <code className="font-mono">VITE_FIREBASE_CONFIG</code> from
                environment variables.
              </p>
            )}
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleClearAll}
              disabled={!hasAnyStored}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Saved Setup
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                {savedNotice ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Saved
                  </>
                ) : (
                  'Save Configuration'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
