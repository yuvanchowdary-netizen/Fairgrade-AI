import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  DoorOpen,
  Loader2,
  Sparkles,
  Users,
} from 'lucide-react';
import { ALL_ROLES, type AgeMode, type AuthUser, type RoomState, type StudentRole } from '../types';
import { ROLE_STYLES } from '../utils/roleStyles';
import { AccountRoleIcon, ProjectRoleIcon } from './RoleIcon';

interface StudentJoinRoomPageProps {
  studentUser: AuthUser;
  ageMode: AgeMode;
  initialRoomCode: string | null;
  joinedRooms: RoomState[];
  isJoining: boolean;
  joinError: string | null;
  onJoinRoom: (roomCode: string, role: StudentRole) => void;
  onEnterExistingRoom: (roomCode: string) => void;
}

const ROLE_DESCRIPTIONS: Record<StudentRole, { secondary: string; primary: string }> = {
  'Project Manager': {
    secondary: 'Tracks milestones, coordinates tasks, and keeps teammates on schedule.',
    primary: 'Helps the team stay on track and finish every part on time.',
  },
  Researcher: {
    secondary: 'Gathers data, verifies sources, and compiles key technical findings.',
    primary: 'Looks up cool facts and checks that our answers are right.',
  },
  'Slide Designer': {
    secondary: 'Builds slides, charts, and clear visual layouts for the final deck.',
    primary: 'Makes the slides neat, colorful, and easy to read.',
  },
  'Fact Finder': {
    secondary: 'Fact-checks claims, citations, and calculations across the project.',
    primary: 'Double-checks facts and numbers so nothing is wrong.',
  },
  'Poster Artist': {
    secondary: 'Designs diagrams, models, infographics, and physical/digital visuals.',
    primary: 'Draws pictures, diagrams, and posters for the project.',
  },
  Presenter: {
    secondary: 'Prepares talking points, demos the prototype, and leads Q&A.',
    primary: 'Practices speaking clearly to share the team work with the class.',
  },
};

export function StudentJoinRoomPage({
  studentUser,
  ageMode,
  initialRoomCode,
  joinedRooms,
  isJoining,
  joinError,
  onJoinRoom,
  onEnterExistingRoom,
}: StudentJoinRoomPageProps) {
  const isPrimary = ageMode === 'primary';
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode ?? '');
  const [selectedRole, setSelectedRole] = useState<StudentRole>('Researcher');

  useEffect(() => {
    if (initialRoomCode) {
      setRoomCodeInput(initialRoomCode);
    }
  }, [initialRoomCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCodeInput.trim()) return;
    onJoinRoom(roomCodeInput.trim(), selectedRole);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <AccountRoleIcon role="student" className="h-6 w-6" />
            </div>
            <div>
              <p className="inline-flex items-center gap-1 text-xs font-bold tracking-wider text-emerald-700 uppercase">
                Student Lobby
              </p>
              <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                {isPrimary
                  ? `Hi ${studentUser.displayName.split(' ')[0]}! Ready to join your team?`
                  : `Welcome, ${studentUser.displayName}`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {isPrimary
                  ? 'Type the secret room code from your teacher and pick your job in the group.'
                  : 'Enter the Project Room Code shared by your teacher and choose your assigned team role.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRoomCodeInput('ROOM-101')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Fill Demo Code (ROOM-101)</span>
          </button>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Join Room Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Join a Project Room</h3>
              <p className="text-xs text-slate-500">
                Signed in as <strong>{studentUser.displayName}</strong> ({studentUser.email})
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="student-room-code"
                className="block text-xs font-bold tracking-wide text-slate-700 uppercase"
              >
                1. Teacher&apos;s Project Room Code
              </label>
              <input
                id="student-room-code"
                type="text"
                required
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. ROOM-101"
                className="mt-1.5 w-full rounded-xl border-2 border-slate-300 px-4 py-3 font-mono text-base font-bold tracking-widest text-slate-900 uppercase placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
              />
              {roomCodeInput.trim().toUpperCase() !== 'ROOM-101' && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900">
                  <span>Don&apos;t have a code from your teacher yet?</span>
                  <button
                    type="button"
                    onClick={() => setRoomCodeInput('ROOM-101')}
                    className="font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
                  >
                    Use sample room ROOM-101
                  </button>
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-bold tracking-wide text-slate-700 uppercase">
                2. Choose Your Project Role
              </span>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {ALL_ROLES.map((role) => {
                  const selected = selectedRole === role;
                  const style = ROLE_STYLES[role];
                  const desc = isPrimary
                    ? ROLE_DESCRIPTIONS[role].primary
                    : ROLE_DESCRIPTIONS[role].secondary;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setSelectedRole(role)}
                      aria-pressed={selected}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                          >
                            <ProjectRoleIcon role={role} className="h-4 w-4" />
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                          >
                            {role}
                          </span>
                        </div>
                        {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                      </div>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-600">{desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {joinError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{joinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isJoining || !roomCodeInput.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isJoining ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying Room Code…</span>
                </>
              ) : (
                <>
                  <span>Join Project Room</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </section>

        {/* Joined Rooms Sidebar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">Your Project Rooms</h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {joinedRooms.length}
            </span>
          </div>

          {joinedRooms.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              <p className="text-xs font-semibold text-slate-700">No rooms joined yet</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Ask your teacher for the Project Room Code (or click{' '}
                <strong>Fill Demo Code</strong> above to explore the Renewable Energy Model team).
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {joinedRooms.map((room) => {
                const myEntry = room.students.find(
                  (s) =>
                    (s.uid && s.uid === studentUser.uid) ||
                    (s.email && s.email.toLowerCase() === studentUser.email.toLowerCase()),
                );
                return (
                  <button
                    key={room.roomCode}
                    type="button"
                    onClick={() => onEnterExistingRoom(room.roomCode)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-emerald-400 hover:bg-white"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {room.roomCode}
                        </span>
                        <p className="truncate text-xs font-bold text-slate-900">
                          {room.projectName}
                        </p>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        {myEntry ? (
                          <>
                            <ProjectRoleIcon role={myEntry.role} className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Your role: {myEntry.role}</span>
                          </>
                        ) : (
                          <span>{room.students.length} teammates</span>
                        )}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-emerald-600" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
