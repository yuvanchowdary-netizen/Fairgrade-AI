import { useState } from 'react';
import {
  Check,
  Copy,
  DoorOpen,
  Link2,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { ALL_ROLES, type CheckIn, type RoomState, type StudentRole } from '../types';
import { ROLE_STYLES, getInitials } from '../utils/roleStyles';
import { ProjectRoleIcon } from './RoleIcon';

interface TeacherRosterPanelProps {
  room: RoomState;
  checkIns: CheckIn[];
  onAddStudent: (name: string, role: StudentRole, email?: string) => void;
  onUpdateStudentRole: (studentId: string, role: StudentRole) => void;
  onRemoveStudent: (studentId: string) => void;
  onUpdateAccessSettings: (settings: { isLocked?: boolean; restrictToRoster?: boolean }) => void;
  onDeleteRoom: () => void;
}

export function TeacherRosterPanel({
  room,
  checkIns,
  onAddStudent,
  onUpdateStudentRole,
  onRemoveStudent,
  onUpdateAccessSettings,
  onDeleteRoom,
}: TeacherRosterPanelProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<StudentRole>('Researcher');

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${encodeURIComponent(room.roomCode)}`
      : `https://fairgrade-ai.vercel.app/?room=${encodeURIComponent(room.roomCode)}`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddStudent(newName.trim(), newRole, newEmail.trim() || undefined);
    setNewName('');
    setNewEmail('');
  };

  const logCounts = new Map<string, number>();
  for (const ci of checkIns) {
    logCounts.set(ci.studentId, (logCounts.get(ci.studentId) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      {/* Shareable Room Code Banner */}
      <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-wide text-indigo-700 uppercase">
                Student Join Credentials
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <span className="rounded-lg border border-indigo-200 bg-white px-3 py-1 font-mono text-xl font-extrabold tracking-widest text-slate-900">
                  {room.roomCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Code Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Students sign in with Google, pick <strong>Student</strong>, and enter this code to
                join <strong>{room.projectName}</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4" />
                <span>Invite Link Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4" />
                <span>Copy Direct Student Join Link</span>
              </>
            )}
          </button>
        </div>

        {/* Access Security Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200/70 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateAccessSettings({ isLocked: !room.isLocked })}
              aria-pressed={Boolean(room.isLocked)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                room.isLocked
                  ? 'border-amber-300 bg-amber-100 text-amber-900'
                  : 'border-indigo-200 bg-white text-slate-700 hover:bg-indigo-50'
              }`}
            >
              {room.isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              <span>{room.isLocked ? 'Room Locked (New Joins Blocked)' : 'Room Open for Joins'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateAccessSettings({ restrictToRoster: !room.restrictToRoster })
              }
              aria-pressed={Boolean(room.restrictToRoster)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                room.restrictToRoster
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                  : 'border-indigo-200 bg-white text-slate-700 hover:bg-indigo-50'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {room.restrictToRoster ? 'Roster-Only Mode Active' : 'Allow Any Signed-In Student'}
              </span>
            </button>
          </div>

          {room.roomCode !== 'ROOM-101' && (
            <div className="flex items-center gap-2">
              {confirmDelete ? (
                <>
                  <button
                    type="button"
                    onClick={onDeleteRoom}
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700"
                  >
                    Confirm Delete Room
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Room</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Roster Table + Manual Add */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Room Roster ({room.students.length})
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              Students appear automatically when they join with the code
            </span>
          </div>

          {room.students.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No students have joined room <strong className="font-mono">{room.roomCode}</strong>{' '}
              yet. Share the Room Code above or add students manually on the right.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {room.students.map((student) => {
                const style = ROLE_STYLES[student.role];
                const logs = logCounts.get(student.id) ?? 0;
                return (
                  <div
                    key={student.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${style.avatarBg}`}
                      >
                        {getInitials(student.name)}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{student.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {student.email ?? 'No email'} &bull; {logs}{' '}
                          {logs === 1 ? 'check-in' : 'check-ins'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                        title={student.role}
                      >
                        <ProjectRoleIcon role={student.role} className="h-3.5 w-3.5" />
                      </span>
                      <select
                        value={student.role}
                        onChange={(e) =>
                          onUpdateStudentRole(student.id, e.target.value as StudentRole)
                        }
                        aria-label={`Role for ${student.name}`}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        {ALL_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => onRemoveStudent(student.id)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remove ${student.name}`}
                        title="Remove from room"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Manual Student Addition */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">Pre-Enroll Student</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Optionally add teammates in advance; when they sign in with matching email, they merge
            automatically.
          </p>

          <form onSubmit={handleAdd} className="mt-4 space-y-3">
            <div>
              <label htmlFor="roster-name" className="block text-xs font-semibold text-slate-700">
                Full Name
              </label>
              <input
                id="roster-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Daniel Tan"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="roster-email" className="block text-xs font-semibold text-slate-700">
                Student Email (Optional)
              </label>
              <input
                id="roster-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="e.g. daniel@school.edu"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="roster-role" className="block text-xs font-semibold text-slate-700">
                Assigned Role
              </label>
              <select
                id="roster-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as StudentRole)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {ALL_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600"
            >
              <Plus className="h-4 w-4" />
              <span>Add to Roster</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
