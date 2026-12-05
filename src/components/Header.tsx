import { useEffect, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ClipboardCheck,
  Cloud,
  Database,
  DoorOpen,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
  Scale,
  Smile,
  UserCheck,
} from 'lucide-react';
import { SIMULATED_GOOGLE_PROFILES } from '../services/roomSyncService';
import type { ActiveTab, AgeMode, AuthUser } from '../types';
import { getInitials } from '../utils/roleStyles';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  ageMode: AgeMode;
  onChangeAgeMode: (mode: AgeMode) => void;
  onLoadSampleClass: () => void;
  onOpenApiKeyModal: () => void;
  onOpenCloudSetupModal: () => void;
  hasApiKey: boolean;
  isFirebaseActive: boolean;
  syncMode: 'firestore' | 'local';
  roomCode: string;
  onChangeRoomCode: (code: string) => void;
  currentUser: AuthUser | null;
  onGoogleSignIn: () => void;
  onSelectSimulatedUser: (user: AuthUser) => void;
  onSignOut: () => void;
  projectName: string;
}

export function Header({
  activeTab,
  onTabChange,
  ageMode,
  onChangeAgeMode,
  onLoadSampleClass,
  onOpenApiKeyModal,
  onOpenCloudSetupModal,
  hasApiKey,
  isFirebaseActive,
  syncMode,
  roomCode,
  onChangeRoomCode,
  currentUser,
  onGoogleSignIn,
  onSelectSimulatedUser,
  onSignOut,
  projectName,
}: HeaderProps) {
  const [roomInput, setRoomInput] = useState(roomCode);
  const [showSimMenu, setShowSimMenu] = useState(false);

  useEffect(() => {
    setRoomInput(roomCode);
  }, [roomCode]);

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomInput.trim()) return;
    onChangeRoomCode(roomInput);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Top Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                  FairGrade AI
                </h1>
                <span className="hidden rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 md:inline-block">
                  {projectName}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Role-based group progress &amp; equitable grading
              </p>
            </div>
          </div>

          {/* Right Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Primary vs Secondary Mode Toggle */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              role="group"
              aria-label="Grade level mode"
            >
              <button
                type="button"
                onClick={() => onChangeAgeMode('primary')}
                aria-pressed={ageMode === 'primary'}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  ageMode === 'primary'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Primary Mode (Ages 7–12)"
              >
                <Smile className="h-3.5 w-3.5" />
                <span>Primary (7–12)</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeAgeMode('secondary')}
                aria-pressed={ageMode === 'secondary'}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  ageMode === 'secondary'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Secondary Mode (Ages 13–17)"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                <span>Secondary (13–17)</span>
              </button>
            </div>

            {/* Project Room Code Switcher */}
            <form
              onSubmit={handleRoomSubmit}
              className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
              title={
                syncMode === 'firestore'
                  ? 'Synced via Cloud Firestore'
                  : 'Synced across browser tabs via BroadcastChannel + localStorage'
              }
            >
              <span className="flex items-center gap-1 pl-2 text-[11px] font-semibold text-slate-500">
                <DoorOpen className="h-3.5 w-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Room</span>
              </span>
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                aria-label="Project Room Code"
                className="w-20 bg-transparent px-1.5 py-1 text-xs font-bold tracking-wide text-slate-900 uppercase focus:outline-none sm:w-24"
              />
              <button
                type="submit"
                className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 shadow-2xs transition hover:bg-indigo-50"
              >
                Join
              </button>
            </form>

            {/* Google Sign-In / Profile Switcher */}
            <div className="relative">
              {currentUser ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                      {getInitials(currentUser.displayName)}
                    </span>
                  )}
                  <div className="hidden text-left leading-tight sm:block">
                    <p className="max-w-[115px] truncate text-xs font-semibold text-slate-800">
                      {currentUser.displayName}
                    </p>
                    <p className="max-w-[115px] truncate text-[10px] text-slate-600">
                      {currentUser.isSimulated ? 'Simulated Google' : currentUser.email}
                    </p>
                  </div>

                  {!isFirebaseActive && (
                    <button
                      type="button"
                      onClick={() => setShowSimMenu((prev) => !prev)}
                      aria-expanded={showSimMenu}
                      aria-haspopup="menu"
                      className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                      title="Switch simulated Google account"
                      aria-label="Switch simulated Google account"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Sign out"
                    aria-label="Sign out"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (isFirebaseActive) {
                      onGoogleSignIn();
                    } else {
                      setShowSimMenu((prev) => !prev);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/40"
                >
                  <LogIn className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Sign in with Google</span>
                  {!isFirebaseActive && <ChevronDown className="h-3 w-3 text-slate-400" />}
                </button>
              )}

              {showSimMenu && !isFirebaseActive && (
                <div
                  role="menu"
                  aria-label="Simulated Google accounts"
                  className="absolute right-0 z-40 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
                >
                  <div className="px-2 py-1 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                    Simulated Google Accounts
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {SIMULATED_GOOGLE_PROFILES.map((profile) => {
                      const active = currentUser?.uid === profile.uid;
                      return (
                        <button
                          key={profile.uid}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onSelectSimulatedUser(profile);
                            setShowSimMenu(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            active
                              ? 'bg-indigo-50 font-semibold text-indigo-700'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <p className="font-semibold">{profile.displayName}</p>
                            <p className="text-[11px] text-slate-500">{profile.email}</p>
                          </div>
                          {active && <UserCheck className="h-3.5 w-3.5 text-indigo-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onLoadSampleClass}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <Database className="h-3.5 w-3.5 text-indigo-600" />
              <span>Load Sample Class</span>
            </button>

            <button
              type="button"
              onClick={onOpenCloudSetupModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              title="Configure Firebase Cloud Sync"
            >
              <Cloud className="h-3.5 w-3.5 text-sky-600" />
              <span className="hidden sm:inline">Cloud Setup</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  syncMode === 'firestore' ? 'bg-emerald-500' : 'bg-sky-400'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              title="Configure Gemini API Key"
            >
              <KeyRound className="h-3.5 w-3.5 text-slate-600" />
              <span>API Key</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  hasApiKey ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
                aria-label={hasApiKey ? 'API key configured' : 'Simulated mode active'}
              />
            </button>
          </div>
        </div>

        {/* Navigation Tabs + Sync Status */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            className="-mb-px flex gap-2 overflow-x-auto sm:gap-4"
            role="tablist"
            aria-label="Primary Views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'checkin'}
              onClick={() => onTabChange('checkin')}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'checkin'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-800'
              }`}
            >
              <CheckSquare className="h-4 w-4" />
              <span>Student Check-In</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'report'}
              onClick={() => onTabChange('report')}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'report'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-800'
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>Teacher Grading Report</span>
            </button>
          </nav>

          <span className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:inline-flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                syncMode === 'firestore' ? 'bg-emerald-500' : 'bg-sky-500'
              }`}
            />
            {syncMode === 'firestore'
              ? `Cloud Firestore (${roomCode})`
              : `Multi-Tab Sync (${roomCode})`}
          </span>
        </div>
      </div>
    </header>
  );
}
