import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardCheck,
  Cloud,
  Copy,
  DoorOpen,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageSquareText,
  RefreshCw,
  Scale,
  Smile,
  Users,
} from 'lucide-react';
import type { AccountRole, AgeMode, AuthUser, TeacherRoomTab } from '../types';
import { getInitials } from '../utils/roleStyles';
import { AccountRoleIcon } from './RoleIcon';

interface HeaderProps {
  currentUser: AuthUser;
  accountRole: AccountRole;
  isPresenterDevice: boolean;
  isVerifyingAuth: boolean;
  isSyncingRole: boolean;
  activeRoomCode: string | null;
  projectName?: string;
  teacherTab: TeacherRoomTab;
  onChangeTeacherTab: (tab: TeacherRoomTab) => void;
  ageMode: AgeMode;
  onChangeAgeMode: (mode: AgeMode) => void;
  onInstantSwitchRole: (role: AccountRole) => void;
  onOpenRoleOnboarding: () => void;
  onLockPresenterMode: () => void;
  onBrandSecretTap: () => void;
  onExitRoom: () => void;
  onOpenApiKeyModal: () => void;
  onOpenCloudSetupModal: () => void;
  hasApiKey: boolean;
  isLiveAuth: boolean;
  syncMode: 'firestore' | 'local';
  onSignOut: () => void;
}

export function Header({
  currentUser,
  accountRole,
  isPresenterDevice,
  isVerifyingAuth,
  isSyncingRole,
  activeRoomCode,
  projectName,
  teacherTab,
  onChangeTeacherTab,
  ageMode,
  onChangeAgeMode,
  onInstantSwitchRole,
  onOpenRoleOnboarding,
  onLockPresenterMode,
  onBrandSecretTap,
  onExitRoom,
  onOpenApiKeyModal,
  onOpenCloudSetupModal,
  hasApiKey,
  isLiveAuth,
  syncMode,
  onSignOut,
}: HeaderProps) {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showProfileMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showProfileMenu]);

  const isTeacher = accountRole === 'teacher';

  const handleCopyInvite = async () => {
    if (!activeRoomCode) return;
    const url = `${window.location.origin}/?room=${encodeURIComponent(activeRoomCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Top Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          {/* Left: Brand + Context */}
          <div className="flex flex-wrap items-center gap-3">
            {activeRoomCode && (
              <button
                type="button"
                onClick={onExitRoom}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{isTeacher ? 'All Rooms' : 'Join / Switch Room'}</span>
              </button>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBrandSecretTap}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs focus:outline-none"
                aria-label="FairGrade AI"
              >
                <Scale className="h-4 w-4" />
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                    FairGrade AI
                  </h1>
                  {!isPresenterDevice && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
                        isTeacher
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      <AccountRoleIcon role={accountRole} className="h-3 w-3" />
                      <span>{isTeacher ? 'Teacher' : 'Student'}</span>
                    </span>
                  )}
                  {activeRoomCode && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      <DoorOpen className="h-3 w-3 text-indigo-300" />
                      {activeRoomCode}
                    </span>
                  )}
                  {(isVerifyingAuth || isSyncingRole) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>{isVerifyingAuth ? 'Verifying Google…' : 'Syncing…'}</span>
                    </span>
                  )}
                </div>
                <p className="max-w-[230px] truncate text-[11px] text-slate-500 sm:max-w-xs">
                  {activeRoomCode && projectName
                    ? projectName
                    : isTeacher
                      ? 'Google Classroom & Project Rooms'
                      : 'Join your group project room'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Instant 1-Click Teacher <-> Student Switcher (Unlocked ONLY on Presenter Device) */}
            {isPresenterDevice && (
              <div
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 shadow-2xs"
                role="group"
                aria-label="Presenter role switcher"
                title="Presenter device control: switch instantaneously between Teacher and Student"
              >
                <button
                  type="button"
                  onClick={() => onInstantSwitchRole('teacher')}
                  aria-pressed={isTeacher}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    isTeacher
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <AccountRoleIcon role="teacher" className="h-3.5 w-3.5" />
                  <span>Teacher</span>
                </button>
                <button
                  type="button"
                  onClick={() => onInstantSwitchRole('student')}
                  aria-pressed={!isTeacher}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    !isTeacher
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <AccountRoleIcon role="student" className="h-3.5 w-3.5" />
                  <span>Student</span>
                </button>
              </div>
            )}

            {/* Quick Invite Copy when Teacher is inside a room */}
            {isTeacher && activeRoomCode && (
              <button
                type="button"
                onClick={() => void handleCopyInvite()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                {copiedInvite ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">Copy Invite Link</span>
                  </>
                )}
              </button>
            )}

            {/* Primary vs Secondary Mode Toggle (Student UX) */}
            {!isTeacher && (
              <div
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
                role="group"
                aria-label="Grade level mode"
              >
                <button
                  type="button"
                  onClick={() => onChangeAgeMode('primary')}
                  aria-pressed={ageMode === 'primary'}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                    ageMode === 'primary'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smile className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Primary (7–12)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeAgeMode('secondary')}
                  aria-pressed={ageMode === 'secondary'}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                    ageMode === 'secondary'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Secondary (13–17)</span>
                </button>
              </div>
            )}

            {/* Signed-In User Menu (Developer settings tucked cleanly inside) */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowProfileMenu((prev) => !prev)}
                aria-expanded={showProfileMenu}
                aria-haspopup="menu"
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 transition hover:border-indigo-300 hover:bg-slate-50"
              >
                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.displayName}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                      isTeacher ? 'bg-indigo-600' : 'bg-emerald-600'
                    }`}
                  >
                    {getInitials(currentUser.displayName)}
                  </span>
                )}
                <div className="hidden text-left leading-tight md:block">
                  <p className="max-w-[115px] truncate text-xs font-semibold text-slate-900">
                    {currentUser.displayName}
                  </p>
                  <p className="max-w-[115px] truncate text-[10px] text-slate-500">
                    {currentUser.isSimulated ? 'Interactive Demo' : currentUser.email}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {showProfileMenu && (
                <div
                  role="menu"
                  aria-label="Account actions"
                  className="absolute right-0 z-40 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                >
                  <div className="border-b border-slate-100 px-2.5 py-2">
                    <p className="truncate text-xs font-bold text-slate-900">
                      {currentUser.displayName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{currentUser.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {currentUser.provider === 'firebase-google'
                        ? 'Google Account (Firebase)'
                        : currentUser.provider === 'google-gis'
                          ? 'Google Account (OAuth)'
                          : 'Interactive Demo Session'}
                    </span>
                  </div>

                  {isPresenterDevice && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowProfileMenu(false);
                          onOpenRoleOnboarding();
                        }}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-indigo-600" />
                        <span>Open Role Selection Screen</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowProfileMenu(false);
                          onLockPresenterMode();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-amber-700 transition hover:bg-amber-50"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>Lock Presenter Mode</span>
                      </button>
                    </>
                  )}

                  <div className="my-1 border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenCloudSetupModal();
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Cloud className="h-3.5 w-3.5 text-sky-600" />
                        <span>Google &amp; Cloud Setup</span>
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          syncMode === 'firestore'
                            ? 'bg-emerald-500'
                            : isLiveAuth
                              ? 'bg-sky-500'
                              : 'bg-slate-300'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenApiKeyModal();
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      <span className="inline-flex items-center gap-2">
                        <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                        <span>Gemini AI Key</span>
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          hasApiKey ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowProfileMenu(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Teacher Room Tabs (strictly hidden for Students) */}
        {isTeacher && activeRoomCode && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav
              className="-mb-px flex gap-2 overflow-x-auto sm:gap-4"
              role="tablist"
              aria-label="Teacher Room Views"
            >
              <button
                type="button"
                role="tab"
                aria-selected={teacherTab === 'report'}
                onClick={() => onChangeTeacherTab('report')}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                  teacherTab === 'report'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Grading Report</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={teacherTab === 'feed'}
                onClick={() => onChangeTeacherTab('feed')}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                  teacherTab === 'feed'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                <MessageSquareText className="h-4 w-4" />
                <span>Team Check-Ins &amp; Slides</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={teacherTab === 'roster'}
                onClick={() => onChangeTeacherTab('roster')}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                  teacherTab === 'roster'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                <Users className="h-4 w-4" />
                <span>Roster &amp; Room Code</span>
              </button>
            </nav>

            <span className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:inline-flex">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  syncMode === 'firestore' ? 'bg-emerald-500' : 'bg-sky-500'
                }`}
              />
              {syncMode === 'firestore' ? 'Synced to cloud' : 'Saved on this device'}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}
