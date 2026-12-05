import { ArrowRight, BookOpen, Check, DoorOpen, LogOut, Scale } from 'lucide-react';
import type { AccountRole, AuthUser } from '../types';
import { getInitials } from '../utils/roleStyles';
import { AccountRoleIcon } from './RoleIcon';

interface RoleSelectionPageProps {
  user: AuthUser;
  pendingRoomCode: string | null;
  onSelectRole: (role: AccountRole) => void;
  onSignOut: () => void;
}

export function RoleSelectionPage({
  user,
  pendingRoomCode,
  onSelectRole,
  onSignOut,
}: RoleSelectionPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-4xl flex-col justify-between px-4 py-8 sm:px-6">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Scale className="h-5 w-5" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              FairGrade AI
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-2 pl-1.5 shadow-2xs">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                className="h-7 w-7 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                {getInitials(user.displayName)}
              </span>
            )}
            <div className="pr-1 leading-tight">
              <p className="text-xs font-bold text-slate-900">{user.displayName}</p>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Center Choice Cards */}
        <main className="my-10 space-y-8">
          <div className="text-center">
            <p className="text-xs font-bold tracking-widest text-indigo-700 uppercase">
              Step 2 of 2 — Account Type
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Welcome, {user.displayName.split(' ')[0]}. Choose your role.
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
              Your workspace permissions adapt to your role. Teachers manage classes and grades;
              students join assigned project rooms and submit evidence.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {/* Teacher Card */}
            <button
              type="button"
              onClick={() => onSelectRole('teacher')}
              className="group flex flex-col justify-between rounded-3xl border-2 border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-indigo-500 hover:shadow-md focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none sm:p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white">
                    <AccountRoleIcon role="teacher" className="h-6 w-6" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-700">
                    <AccountRoleIcon role="teacher" className="h-3.5 w-3.5" />
                    Educator Account
                  </span>
                </div>

                <h2 className="mt-5 text-xl font-bold text-slate-900">I am a Teacher</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Oversee group projects across your class, connect Google Classroom, and generate
                  individual fairness reports.
                </p>

                <ul className="mt-5 space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>Connect Google Classroom to inspect courses &amp; student Slides/Docs</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>Create project rooms with shareable invite codes &amp; links</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>Run Gemini grading reports, rubric sliders, overrides &amp; CSV export</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-sm font-bold text-indigo-700">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4" />
                  Open Teacher Dashboard
                </span>
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </div>
            </button>

            {/* Student Card */}
            <button
              type="button"
              onClick={() => onSelectRole('student')}
              className="group flex flex-col justify-between rounded-3xl border-2 border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-emerald-500 hover:shadow-md focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none sm:p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-600 group-hover:text-white">
                    <AccountRoleIcon role="student" className="h-6 w-6" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                    <AccountRoleIcon role="student" className="h-3.5 w-3.5" />
                    Student Account
                  </span>
                </div>

                <h2 className="mt-5 text-xl font-bold text-slate-900">I am a Student</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Join your teacher&apos;s project room with a code, claim your role, and prove your
                  contributions as you work.
                </p>

                {pendingRoomCode && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                    <DoorOpen className="h-3.5 w-3.5" />
                    <span>Ready to join room {pendingRoomCode}</span>
                  </div>
                )}

                <ul className="mt-5 space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Enter your teacher&apos;s Room Code or invite link to join your team</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Submit quick voice or text check-ins with Gemini proof verification</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Log peer teamwork pulses and view your group&apos;s progress feed</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-sm font-bold text-emerald-700">
                <span className="inline-flex items-center gap-1.5">
                  <DoorOpen className="h-4 w-4" />
                  Join a Project Room
                </span>
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </div>
            </button>
          </div>
        </main>

        <footer className="text-center text-xs text-slate-500">
          Your role selection is bound to your signed-in account to protect teacher grading data.
        </footer>
      </div>
    </div>
  );
}
