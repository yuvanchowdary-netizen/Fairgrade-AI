import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Sparkles, Trash2, X } from 'lucide-react';
import {
  GEMINI_MODEL,
  clearApiKey,
  getApiKeySource,
  getEnvApiKey,
  getStoredApiKey,
  saveApiKey,
} from '../services/geminiService';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeyChanged: () => void;
}

export function ApiKeyModal({ isOpen, onClose, onKeyChanged }: ApiKeyModalProps) {
  const [inputKey, setInputKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setInputKey(getStoredApiKey());
      setSavedNotice(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const envKeyPresent = Boolean(getEnvApiKey());
  const source = getApiKeySource();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveApiKey(inputKey);
    onKeyChanged();
    setSavedNotice(true);
    setTimeout(() => {
      onClose();
    }, 550);
  };

  const handleClear = () => {
    clearApiKey();
    setInputKey('');
    onKeyChanged();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 id="api-key-modal-title" className="text-base font-bold text-slate-900">
                Gemini API Key Settings
              </h2>
              <p className="text-xs text-slate-500">
                Uses <code className="rounded bg-slate-100 px-1 py-0.5">{GEMINI_MODEL}</code> (Free Tier)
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
              Active: Custom key saved in browser localStorage.
            </p>
          )}
          {source === 'server' && (
            <p className="flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Active: Secure server-side <code className="font-mono">GEMINI_API_KEY</code> proxy (
              <code className="font-mono">/api/gemini</code>) — hidden from browser bundles.
            </p>
          )}
          {source === 'env' && (
            <p className="flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Active: Using <code className="font-mono">VITE_GEMINI_API_KEY</code> from{' '}
              <code className="font-mono">.env</code>.
            </p>
          )}
          {source === 'none' && (
            <p className="flex items-start gap-1.5 text-amber-800">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Simulated Demo Mode:</strong> No API key provided yet. Smart Nudges and
                Grading Reports still run smoothly with realistic local analysis.
              </span>
            </p>
          )}
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label htmlFor="gemini-api-key-input" className="block text-xs font-semibold text-slate-700">
              Paste Gemini API Key (saved in localStorage)
            </label>
            <div className="relative mt-1.5">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {envKeyPresent && (
              <p className="mt-1.5 text-[11px] text-slate-500">
                Leave blank and save to fall back to your <code className="font-mono">.env</code> key.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleClear}
              disabled={!getStoredApiKey()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Saved Key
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
                  'Save Key'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
