import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  DoorOpen,
  KeyRound,
  Loader2,
  Scale,
  Settings2,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import {
  getEffectiveGoogleClientId,
  isFirebaseConfigured,
  isLiveGoogleAuthAvailable,
} from '../services/roomSyncService';
import type { AccountRole } from '../types';
import { AccountRoleIcon } from './RoleIcon';

interface LoginPageProps {
  isPresenterDevice: boolean;
  pendingRoomCode: string | null;
  authError: string | null;
  isSigningIn: boolean;
  onGoogleSignIn: () => void;
  onInstantDemoLaunch: (role: AccountRole, openDemoRoom: boolean) => void;
  onDemoSignIn: (params: {
    displayName: string;
    email: string;
    presetUid?: string;
    chooseRoleNext?: boolean;
  }) => void;
  onOpenCloudSetup: () => void;
  onOpenApiKeyModal: () => void;
  onBrandSecretTap: () => void;
  hasApiKey: boolean;
}

function GoogleLogoMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.28a12 12 0 0 0 0 10.76l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

export function LoginPage({
  isPresenterDevice,
  pendingRoomCode,
  authError,
  isSigningIn,
  onGoogleSignIn,
  onInstantDemoLaunch,
  onDemoSignIn,
  onOpenCloudSetup,
  onOpenApiKeyModal,
  onBrandSecretTap,
  hasApiKey,
}: LoginPageProps) {
  const [customName, setCustomName] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(!isPresenterDevice);

  const liveAuthReady = isLiveGoogleAuthAvailable();
  const firebaseReady = isFirebaseConfigured();
  const gisReady = Boolean(getEffectiveGoogleClientId());

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    onDemoSignIn({
      displayName: customName.trim(),
      email:
        customEmail.trim() ||
        `${customName.trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'member'}@school.edu`,
      chooseRoleNext: true,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-6 sm:px-6 sm:py-10">
        {/* Top Utility Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBrandSecretTap}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                FairGrade AI
              </span>
              <p className="text-xs text-slate-500">Equitable group project grading</p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCloudSetup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-slate-50"
            >
              <Settings2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>Google Auth &amp; Cloud Setup</span>
              <span
                className={`h-2 w-2 rounded-full ${liveAuthReady ? 'bg-emerald-500' : 'bg-amber-400'}`}
              />
            </button>

            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <KeyRound className="h-3.5 w-3.5 text-slate-600" />
              <span>Gemini Key</span>
              <span
                className={`h-2 w-2 rounded-full ${hasApiKey ? 'bg-emerald-500' : 'bg-amber-400'}`}
              />
            </button>
          </div>
        </header>

        {/* Main Split Layout */}
        <main className="my-8 grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Narrative Column */}
          <section className="space-y-6 lg:col-span-6">
            {pendingRoomCode && (
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-800">
                <DoorOpen className="h-3.5 w-3.5" />
                <span>
                  Invited to Project Room <strong className="font-mono">{pendingRoomCode}</strong> —
                  sign in to join
                </span>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-xs font-bold tracking-widest text-indigo-700 uppercase">
                Verified Group Accountability
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
                Fair grades for every teammate, backed by real work.
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Teachers connect Google Classroom and launch project rooms in seconds. Students join
                with a room code, log evidence-verified progress, and receive transparent individual
                credit.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <BookOpen className="h-5 w-5 text-indigo-600" />
                <h2 className="mt-2.5 text-sm font-bold text-slate-900">Google Classroom Sync</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Pull active courses, assignments, and attached student Slides or Docs directly.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <h2 className="mt-2.5 text-sm font-bold text-slate-900">Role-Scoped Access</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Separate Teacher and Student workspaces keep grading reports and overrides private.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <Users className="h-5 w-5 text-sky-600" />
                <h2 className="mt-2.5 text-sm font-bold text-slate-900">Room Code Lobbies</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Students join with a short code, select their project role, and check in with proof.
                </p>
              </div>
            </div>
          </section>

          {/* Right Auth Card */}
          <section className="lg:col-span-6">
            <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/60 sm:p-8">
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Sign in to FairGrade AI
                </h2>
                <p className="text-xs text-slate-600">
                  {isPresenterDevice ? (
                    <>
                      Presenter device unlocked — use live Google Sign-In or launch directly as{' '}
                      <strong className="text-slate-800">Teacher</strong> or{' '}
                      <strong className="text-slate-800">Student</strong> and switch anytime.
                    </>
                  ) : (
                    <>
                      Sign in with your Google or school account, then choose whether you are a{' '}
                      <strong className="text-slate-800">Teacher</strong> or a{' '}
                      <strong className="text-slate-800">Student</strong>.
                    </>
                  )}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {authError}
                </div>
              )}

              {/* Primary Optimistic Google Sign-In */}
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onGoogleSignIn}
                  className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-indigo-400 hover:bg-slate-50 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSigningIn ? (
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                  ) : (
                    <GoogleLogoMark />
                  )}
                  <span>{isSigningIn ? 'Signing in with Google…' : 'Continue with Google'}</span>
                </button>

                {liveAuthReady ? (
                  <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      Live Google OAuth active (
                      {firebaseReady ? 'Firebase Auth + Firestore' : 'Google Identity Services'})
                    </span>
                  </p>
                ) : (
                  <p className="text-center text-[11px] text-slate-500">
                    No OAuth keys configured on this browser yet — clicking above opens instant demo
                    mode, or{' '}
                    <button
                      type="button"
                      onClick={onOpenCloudSetup}
                      className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-800"
                    >
                      connect Firebase / Google OAuth
                    </button>
                    .
                  </p>
                )}

                {!firebaseReady && gisReady && (
                  <p className="text-center text-[11px] text-slate-500">
                    Google Sign-In, Classroom, Drive &amp; Slides live. Add Firebase in Setup for
                    multi-device room sync.
                  </p>
                )}
              </div>

              {/* Instant 1-Click Demo Launchers (Presenter Device Only) */}
              {isPresenterDevice && (
                <div className="mt-6 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-indigo-800 uppercase">
                      <Zap className="h-3.5 w-3.5 text-indigo-600" />
                      Presenter Quick Launch
                    </span>
                    <span className="text-[10px] font-semibold text-indigo-600">
                      This computer only
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => onInstantDemoLaunch('teacher', true)}
                      className="group flex flex-col items-start rounded-xl border border-indigo-200 bg-white p-3 text-left shadow-2xs transition hover:border-indigo-500 hover:bg-indigo-600 hover:text-white"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition group-hover:bg-white/20 group-hover:text-white">
                        <AccountRoleIcon role="teacher" className="h-4 w-4" />
                      </span>
                      <span className="mt-2 text-xs font-bold">Enter as Teacher</span>
                      <span className="mt-0.5 text-[10px] text-slate-500 group-hover:text-indigo-100">
                        Classroom + AI Grading
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onInstantDemoLaunch('student', true)}
                      className="group flex flex-col items-start rounded-xl border border-emerald-200 bg-white p-3 text-left shadow-2xs transition hover:border-emerald-500 hover:bg-emerald-600 hover:text-white"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 transition group-hover:bg-white/20 group-hover:text-white">
                        <AccountRoleIcon role="student" className="h-4 w-4" />
                      </span>
                      <span className="mt-2 text-xs font-bold">Enter as Student</span>
                      <span className="mt-0.5 text-[10px] text-slate-500 group-hover:text-emerald-100">
                        {pendingRoomCode ? `Join ${pendingRoomCode}` : 'Check-Ins & Proof Audit'}
                      </span>
                    </button>
                  </div>

                  <p className="mt-2.5 text-[11px] leading-snug text-slate-600">
                    Pre-loads <strong>ROOM-101</strong> so you can toggle between Teacher and
                    Student live in the top bar without signing out.
                  </p>
                </div>
              )}

              {/* Custom Account Entry -> leads to Role Selection */}
              <div className="mt-5 border-t border-slate-100 pt-4">
                {isPresenterDevice ? (
                  <button
                    type="button"
                    onClick={() => setShowCustomForm((prev) => !prev)}
                    className="w-full text-center text-xs font-semibold text-slate-600 hover:text-indigo-700"
                  >
                    {showCustomForm
                      ? 'Hide custom name sign-in'
                      : 'Or sign in with your own name to demo the Role Selection screen'}
                  </button>
                ) : (
                  <p className="text-center text-xs font-semibold text-slate-700">
                    Or continue with your school name &amp; email
                  </p>
                )}

                {(showCustomForm || !isPresenterDevice) && (
                  <form onSubmit={handleCustomSubmit} className="mt-3 space-y-2.5">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="login-name"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          Your Name
                        </label>
                        <input
                          id="login-name"
                          type="text"
                          required
                          value={customName}
                          onChange={(e) => setCustomName(e.target.value)}
                          placeholder="e.g. Yuvan Chowdary"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="login-email"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          Email
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          value={customEmail}
                          onChange={(e) => setCustomEmail(e.target.value)}
                          placeholder="yuvan@school.edu"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600"
                    >
                      <span>Continue to Role Selection</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500">
          <span>FairGrade AI — Role-based group project tracking &amp; Gemini fairness audits</span>
          <span>Teachers own grading reports; students access only their joined project rooms</span>
        </footer>
      </div>
    </div>
  );
}
