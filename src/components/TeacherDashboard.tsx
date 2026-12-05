import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ClipboardList,
  Copy,
  Database,
  DoorOpen,
  FileSpreadsheet,
  Link2,
  Lock,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { AuthUser, RoomState } from '../types';
import { formatTimestamp } from '../utils/dateFormat';
import {
  GoogleClassroomPanel,
  type ClassroomRoomImportPayload,
} from './GoogleClassroomPanel';
import { AccountRoleIcon } from './RoleIcon';

interface TeacherDashboardProps {
  teacher: AuthUser;
  rooms: RoomState[];
  syncMode: 'firestore' | 'local';
  oauthToken: string;
  onOAuthTokenUpdated: (token: string) => void;
  onOpenCloudSetup: () => void;
  onCreateRoom: (params: {
    projectName: string;
    courseName?: string;
    sharedDocUrl?: string;
    customCode?: string;
  }) => void;
  onImportClassroomAssignment: (payload: ClassroomRoomImportPayload) => void;
  onOpenRoom: (roomCode: string) => void;
  onLoadSampleRoom: () => void;
}

export function TeacherDashboard({
  teacher,
  rooms,
  syncMode,
  oauthToken,
  onOAuthTokenUpdated,
  onOpenCloudSetup,
  onCreateRoom,
  onImportClassroomAssignment,
  onOpenRoom,
  onLoadSampleRoom,
}: TeacherDashboardProps) {
  const [projectName, setProjectName] = useState('');
  const [courseName, setCourseName] = useState('');
  const [sharedDocUrl, setSharedDocUrl] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const totalStudents = rooms.reduce((acc, r) => acc + r.students.length, 0);
  const totalCheckIns = rooms.reduce((acc, r) => acc + r.checkIns.length, 0);

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) return;
    onCreateRoom({
      projectName: projectName.trim(),
      courseName: courseName.trim() || undefined,
      sharedDocUrl: sharedDocUrl.trim() || undefined,
      customCode: customCode.trim() || undefined,
    });
    setProjectName('');
    setCourseName('');
    setSharedDocUrl('');
    setCustomCode('');
  };

  const handleCopyInviteLink = async (roomCode: string) => {
    const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(roomCode)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedCode(roomCode);
      setTimeout(() => setCopiedCode((prev) => (prev === roomCode ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failures.
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome & Stats Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <AccountRoleIcon role="teacher" className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-indigo-700 uppercase">
                Teacher Control Center
              </p>
              <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                Welcome back, {teacher.displayName}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Launch project rooms, share invite codes with students, or import group assignments
                directly from Google Classroom.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLoadSampleRoom}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          >
            <Database className="h-4 w-4 text-indigo-600" />
            <span>Open Demo Room (ROOM-101)</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3">
            <p className="text-[11px] font-semibold text-slate-500">Project Rooms</p>
            <p className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums">
              {rooms.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3">
            <p className="text-[11px] font-semibold text-slate-500">Enrolled Students</p>
            <p className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums">
              {totalStudents}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3">
            <p className="text-[11px] font-semibold text-slate-500">Evidence Check-Ins</p>
            <p className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums">
              {totalCheckIns}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3">
            <p className="text-[11px] font-semibold text-slate-500">Save Status</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <span
                className={`h-2 w-2 rounded-full ${
                  syncMode === 'firestore' ? 'bg-emerald-500' : 'bg-sky-500'
                }`}
              />
              {syncMode === 'firestore' ? 'Synced to Cloud' : 'Ready on This Device'}
            </p>
          </div>
        </div>
      </section>

      {/* Active Project Rooms & Quick Create (Most Important Action First!) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Room Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Create New Project Room</h3>
              <p className="text-xs text-slate-500">
                Generates a unique Room Code students use to join
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitCreate} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="new-room-project"
                className="block text-xs font-semibold text-slate-700"
              >
                Project Title
              </label>
              <input
                id="new-room-project"
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Solar Car Engineering Challenge"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-room-course"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Class / Subject (Optional)
                </label>
                <input
                  id="new-room-course"
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. Sec 2E Science"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-room-code"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Custom Code (Optional)
                </label>
                <input
                  id="new-room-code"
                  type="text"
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                  placeholder="Auto e.g. SOLA-7K"
                  maxLength={14}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="new-room-doc" className="block text-xs font-semibold text-slate-700">
                Shared Google Slides or Doc URL (Optional)
              </label>
              <div className="relative mt-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="new-room-doc"
                  type="url"
                  value={sharedDocUrl}
                  onChange={(e) => setSharedDocUrl(e.target.value)}
                  placeholder="https://docs.google.com/presentation/d/..."
                  className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Create Project Room &amp; Open</span>
            </button>
          </form>
        </section>

        {/* Active Project Rooms List */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DoorOpen className="h-5 w-5 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">Your Project Rooms</h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {rooms.map((room) => (
              <div
                key={room.roomCode}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-indigo-300 hover:bg-white sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-indigo-600 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide text-white">
                      {room.roomCode}
                    </span>
                    <h4 className="truncate text-sm font-bold text-slate-900">
                      {room.projectName}
                    </h4>
                    {room.isLocked && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <Lock className="h-2.5 w-2.5" />
                        Locked
                      </span>
                    )}
                    {room.restrictToRoster && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <ShieldCheck className="h-2.5 w-2.5" />
                        Roster Only
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    {room.courseName && (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <BookOpen className="h-3 w-3" />
                        {room.courseName}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3 text-slate-400" />
                      {room.students.length} students
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ClipboardList className="h-3 w-3 text-slate-400" />
                      {room.checkIns.length} check-ins
                    </span>
                    {room.sharedDocUrl && (
                      <span className="inline-flex items-center gap-1 text-indigo-700">
                        <FileSpreadsheet className="h-3 w-3" />
                        Slides linked
                      </span>
                    )}
                    <span className="text-slate-400">
                      Updated {formatTimestamp(room.updatedAt)}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyInviteLink(room.roomCode)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
                    title="Copy direct student invite link"
                  >
                    {copiedCode === room.roomCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Invite Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenRoom(room.roomCode)}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600"
                  >
                    <span>Inspect</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      {/* Google Classroom Connector */}
      <GoogleClassroomPanel
        oauthToken={oauthToken}
        onOAuthTokenUpdated={onOAuthTokenUpdated}
        onOpenCloudSetup={onOpenCloudSetup}
        onImportAssignmentToRoom={onImportClassroomAssignment}
      />
    </div>
  );
}
