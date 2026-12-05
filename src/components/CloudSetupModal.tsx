import { useEffect, useState } from 'react';
import { CheckCircle2, Cloud, Radio, Trash2, X } from 'lucide-react';
import {
  clearFirebaseConfig,
  getEnvFirebaseConfigRaw,
  getFirebaseConfigSource,
  getStoredFirebaseConfigRaw,
  saveFirebaseConfigRaw,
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
  const [rawJson, setRawJson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setRawJson(getStoredFirebaseConfigRaw());
      setError(null);
      setSavedNotice(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const source = getFirebaseConfigSource();
  const hasEnvConfig = Boolean(getEnvFirebaseConfigRaw());

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveFirebaseConfigRaw(rawJson);
    if (!res.ok) {
      setError(res.error ?? 'Invalid Firebase configuration JSON.');
      return;
    }
    setError(null);
    onConfigChanged();
    setSavedNotice(true);
    setTimeout(() => {
      onClose();
    }, 550);
  };

  const handleClear = () => {
    clearFirebaseConfig();
    setRawJson('');
    setError(null);
    onConfigChanged();
  };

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
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 id="cloud-setup-modal-title" className="text-base font-bold text-slate-900">
                Cloud Setup (Firebase Auth + Firestore)
              </h2>
              <p className="text-xs text-slate-500">
                Enable Google Sign-In &amp; cross-device room sync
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

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          {source === 'localStorage' && (
            <p className="flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Active: Firebase config saved in localStorage (Google Sign-In + Firestore live).
            </p>
          )}
          {source === 'env' && (
            <p className="flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Active: Using <code className="font-mono">VITE_FIREBASE_CONFIG</code> from{' '}
              <code className="font-mono">.env</code>.
            </p>
          )}
          {source === 'none' && (
            <p className="flex items-start gap-1.5 text-sky-900">
              <Radio className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <span>
                <strong>Local Multi-Tab Sync Active:</strong> Without Firebase, rooms sync across
                open browser tabs via <code className="font-mono">BroadcastChannel</code> +{' '}
                <code className="font-mono">localStorage</code>, and you can switch simulated
                Google profiles in the header.
              </span>
            </p>
          )}
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="firebase-config-textarea"
              className="block text-xs font-semibold text-slate-700"
            >
              Paste Firebase Web Config JSON (saved in localStorage)
            </label>
            <textarea
              id="firebase-config-textarea"
              rows={6}
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value);
                setError(null);
              }}
              placeholder={SAMPLE_CONFIG_PLACEHOLDER}
              className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            {error && <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>}
            {hasEnvConfig && (
              <p className="mt-1 text-[11px] text-slate-500">
                Leave empty and save to fall back to <code className="font-mono">.env</code>.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleClear}
              disabled={!getStoredFirebaseConfigRaw()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Saved Config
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
                    Saved!
                  </>
                ) : (
                  'Save Cloud Config'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
