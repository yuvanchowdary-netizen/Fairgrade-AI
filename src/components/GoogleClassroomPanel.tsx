import { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  fetchClassroomCourseWork,
  fetchClassroomCourses,
  fetchClassroomRoster,
  fetchClassroomSubmissions,
  getDemoClassroomBundle,
  type DemoClassroomBundle,
} from '../services/classroomService';
import {
  getOAuthTokenRemainingMinutes,
  hasClassroomScopesGranted,
  isLiveGoogleAuthAvailable,
  isOAuthTokenExpired,
  requestGoogleClassroomAccess,
} from '../services/roomSyncService';
import type {
  ClassroomAssignment,
  ClassroomCourse,
  ClassroomStudentProfile,
  ClassroomSubmission,
} from '../types';
import { sanitizeHttpUrl } from '../utils/security';

export interface ClassroomRoomImportPayload {
  course: ClassroomCourse;
  assignment: ClassroomAssignment;
  roster: ClassroomStudentProfile[];
  submissions: ClassroomSubmission[];
  primaryDocUrl: string;
  isDemo: boolean;
}

interface GoogleClassroomPanelProps {
  oauthToken: string;
  onOAuthTokenUpdated: (token: string) => void;
  onOpenCloudSetup: () => void;
  onImportAssignmentToRoom: (payload: ClassroomRoomImportPayload) => void;
}

function submissionBadgeClass(state: ClassroomSubmission['state'], late: boolean): string {
  if (late) return 'border-rose-200 bg-rose-50 text-rose-700';
  switch (state) {
    case 'TURNED_IN':
    case 'RETURNED':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'CREATED':
    case 'RECLAIMED_BY_STUDENT':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    default:
      return 'border-slate-200 bg-slate-100 text-slate-600';
  }
}

function submissionStateLabel(state: ClassroomSubmission['state'], late: boolean): string {
  const base =
    state === 'TURNED_IN'
      ? 'Turned In'
      : state === 'RETURNED'
        ? 'Returned'
        : state === 'CREATED'
          ? 'In Progress'
          : state === 'RECLAIMED_BY_STUDENT'
            ? 'Reclaimed'
            : 'Assigned';
  return late ? `${base} (Late)` : base;
}

export function GoogleClassroomPanel({
  oauthToken,
  onOAuthTokenUpdated,
  onOpenCloudSetup,
  onImportAssignmentToRoom,
}: GoogleClassroomPanelProps) {
  const [mode, setMode] = useState<'idle' | 'live' | 'demo'>('idle');
  const [demoBundle, setDemoBundle] = useState<DemoClassroomBundle | null>(null);

  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [assignments, setAssignments] = useState<ClassroomAssignment[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');
  const [roster, setRoster] = useState<ClassroomStudentProfile[]>([]);
  const [submissions, setSubmissions] = useState<ClassroomSubmission[]>([]);

  const [isLoadingCourses, setIsLoadingCourses] = useState(false);
  const [isLoadingAssignmentData, setIsLoadingAssignmentData] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeToken, setActiveToken] = useState<string>(oauthToken);

  const liveAuthReady = isLiveGoogleAuthAvailable();
  const hasClassroomScopes = hasClassroomScopesGranted();
  const tokenExpired = isOAuthTokenExpired();
  const remainingMinutes = getOAuthTokenRemainingMinutes();

  const loadLiveCourseDetails = async (token: string, courseId: string) => {
    setIsLoadingAssignmentData(true);
    setError(null);
    const [cwRes, rosterRes] = await Promise.all([
      fetchClassroomCourseWork(token, courseId),
      fetchClassroomRoster(token, courseId),
    ]);

    if (cwRes.error) {
      setError(cwRes.error);
      setAssignments([]);
      setSubmissions([]);
      setIsLoadingAssignmentData(false);
      return;
    }

    const loadedAssignments = cwRes.assignments ?? [];
    const loadedRoster = rosterRes.students ?? [];
    setAssignments(loadedAssignments);
    setRoster(loadedRoster);

    if (loadedAssignments.length > 0) {
      const firstId = loadedAssignments[0].id;
      setSelectedAssignmentId(firstId);
      const subRes = await fetchClassroomSubmissions({
        accessToken: token,
        courseId,
        courseWorkId: firstId,
        roster: loadedRoster,
      });
      if (subRes.error) {
        setError(subRes.error);
        setSubmissions([]);
      } else {
        setSubmissions(subRes.submissions ?? []);
      }
    } else {
      setSelectedAssignmentId('');
      setSubmissions([]);
    }
    setIsLoadingAssignmentData(false);
  };

  const handleConnectLiveClassroom = async () => {
    setError(null);
    setIsLoadingCourses(true);

    let tokenToUse = activeToken || oauthToken;
    const retryWithConsent = Boolean(error);
    if (!tokenToUse || !hasClassroomScopesGranted() || retryWithConsent) {
      const authRes = await requestGoogleClassroomAccess({ forceConsent: retryWithConsent });
      if (authRes.error || !authRes.oauthToken) {
        setError(authRes.error ?? 'Could not authorize Google Classroom.');
        setIsLoadingCourses(false);
        return;
      }
      tokenToUse = authRes.oauthToken;
      setActiveToken(tokenToUse);
      onOAuthTokenUpdated(tokenToUse);
    }

    const coursesRes = await fetchClassroomCourses(tokenToUse);
    if (coursesRes.error) {
      setError(coursesRes.error);
      setIsLoadingCourses(false);
      return;
    }

    const loadedCourses = coursesRes.courses ?? [];
    setMode('live');
    setDemoBundle(null);
    setCourses(loadedCourses);
    setIsLoadingCourses(false);

    if (loadedCourses.length > 0) {
      setSelectedCourseId(loadedCourses[0].id);
      await loadLiveCourseDetails(tokenToUse, loadedCourses[0].id);
    } else {
      setSelectedCourseId('');
      setAssignments([]);
      setSubmissions([]);
      setError(
        'Connected to Google Classroom, but no active courses where you are a teacher were found. Create a class at classroom.google.com or click "Load Demo Google Classroom".',
      );
    }
  };

  const handleLoadDemoClassroom = () => {
    setError(null);
    const bundle = getDemoClassroomBundle();
    setDemoBundle(bundle);
    setMode('demo');
    setCourses(bundle.courses);
    const firstCourse = bundle.courses[0];
    setSelectedCourseId(firstCourse.id);
    const firstAssignments = bundle.assignmentsByCourse[firstCourse.id] ?? [];
    setAssignments(firstAssignments);
    setRoster(bundle.rosterByCourse[firstCourse.id] ?? []);
    const firstAssignment = firstAssignments[0];
    if (firstAssignment) {
      setSelectedAssignmentId(firstAssignment.id);
      setSubmissions(bundle.submissionsByAssignment[firstAssignment.id] ?? []);
    } else {
      setSelectedAssignmentId('');
      setSubmissions([]);
    }
  };

  const handleSelectCourse = async (courseId: string) => {
    setSelectedCourseId(courseId);
    setError(null);
    if (mode === 'demo' && demoBundle) {
      const nextAssignments = demoBundle.assignmentsByCourse[courseId] ?? [];
      setAssignments(nextAssignments);
      setRoster(demoBundle.rosterByCourse[courseId] ?? []);
      const firstAssignment = nextAssignments[0];
      if (firstAssignment) {
        setSelectedAssignmentId(firstAssignment.id);
        setSubmissions(demoBundle.submissionsByAssignment[firstAssignment.id] ?? []);
      } else {
        setSelectedAssignmentId('');
        setSubmissions([]);
      }
      return;
    }

    const tokenToUse = activeToken || oauthToken;
    if (tokenToUse) {
      await loadLiveCourseDetails(tokenToUse, courseId);
    }
  };

  const handleSelectAssignment = async (assignmentId: string) => {
    setSelectedAssignmentId(assignmentId);
    setError(null);
    if (mode === 'demo' && demoBundle) {
      setSubmissions(demoBundle.submissionsByAssignment[assignmentId] ?? []);
      return;
    }

    const tokenToUse = activeToken || oauthToken;
    if (!tokenToUse || !selectedCourseId) return;
    setIsLoadingAssignmentData(true);
    const subRes = await fetchClassroomSubmissions({
      accessToken: tokenToUse,
      courseId: selectedCourseId,
      courseWorkId: assignmentId,
      roster,
    });
    if (subRes.error) {
      setError(subRes.error);
      setSubmissions([]);
    } else {
      setSubmissions(subRes.submissions ?? []);
    }
    setIsLoadingAssignmentData(false);
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) ?? null;
  const selectedAssignment = assignments.find((a) => a.id === selectedAssignmentId) ?? null;

  const firstAttachedDocUrl =
    submissions
      .flatMap((s) => s.attachments)
      .find((att) => att.docType === 'Google Slides' || att.docType === 'Google Doc')
      ?.alternateLink ?? '';

  const turnedInCount = submissions.filter(
    (s) => s.state === 'TURNED_IN' || s.state === 'RETURNED',
  ).length;
  const lateCount = submissions.filter((s) => s.late).length;

  const handleImportRoom = (overrideDocUrl?: string) => {
    if (!selectedCourse || !selectedAssignment) return;
    onImportAssignmentToRoom({
      course: selectedCourse,
      assignment: selectedAssignment,
      roster,
      submissions,
      primaryDocUrl: overrideDocUrl ?? firstAttachedDocUrl,
      isDemo: mode === 'demo',
    });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Google Classroom Project Inspector
              </h2>
              {mode === 'live' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Live Google Classroom
                </span>
              )}
              {mode === 'demo' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  <Sparkles className="h-3 w-3" />
                  Demo Classroom Preview
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Inspect active Classroom courses, student submissions, and attached Slides/Docs — then
              convert any group assignment into a FairGrade Room.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoadingCourses}
            onClick={() => void handleConnectLiveClassroom()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoadingCourses ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>
              {mode === 'live'
                ? 'Refresh Classroom'
                : hasClassroomScopes
                  ? 'Load Live Google Classroom'
                  : 'Connect Google Classroom'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleLoadDemoClassroom}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            <span>Load Demo Classroom</span>
          </button>
        </div>
      </div>

      {mode === 'live' && (tokenExpired || (remainingMinutes !== null && remainingMinutes <= 5)) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          <span>
            {tokenExpired
              ? 'Your Google Classroom OAuth access token has expired.'
              : `Your Google OAuth session expires in ~${remainingMinutes} min.`}
          </span>
          <button
            type="button"
            onClick={() => void handleConnectLiveClassroom()}
            className="shrink-0 font-bold text-amber-900 underline underline-offset-2 hover:text-indigo-700"
          >
            Re-authorize Google Classroom
          </button>
        </div>
      )}

      {!liveAuthReady && mode === 'idle' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
          <span>
            To pull your real Google Classroom courses, add a Google OAuth Client ID (free) in
            Setup — or click <strong>Load Demo Classroom</strong> to test the full Classroom workflow.
          </span>
          <button
            type="button"
            onClick={onOpenCloudSetup}
            className="shrink-0 font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-800"
          >
            Configure Google OAuth
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div className="space-y-1">
            <p className="font-medium">{error}</p>
            {!liveAuthReady && (
              <button
                type="button"
                onClick={onOpenCloudSetup}
                className="font-bold text-rose-900 underline underline-offset-2"
              >
                Open Google Auth &amp; Cloud Setup
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loaded Classroom Browser */}
      {courses.length > 0 && (
        <div className="mt-5 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label
                htmlFor="classroom-course-select"
                className="block text-[11px] font-bold tracking-wide text-slate-600 uppercase"
              >
                1. Select Google Classroom Course
              </label>
              <select
                id="classroom-course-select"
                value={selectedCourseId}
                onChange={(e) => void handleSelectCourse(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                    {course.section ? ` — ${course.section}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="classroom-assignment-select"
                className="block text-[11px] font-bold tracking-wide text-slate-600 uppercase"
              >
                2. Select Project Assignment
              </label>
              <select
                id="classroom-assignment-select"
                value={selectedAssignmentId}
                onChange={(e) => void handleSelectAssignment(e.target.value)}
                disabled={assignments.length === 0 || isLoadingAssignmentData}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
              >
                {assignments.length === 0 ? (
                  <option value="">No published assignments found</option>
                ) : (
                  assignments.map((cw) => (
                    <option key={cw.id} value={cw.id}>
                      {cw.title}
                      {cw.dueDateLabel ? ` (Due ${cw.dueDateLabel})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {isLoadingAssignmentData ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-8 text-xs font-semibold text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              <span>Loading student submissions &amp; attached Google files…</span>
            </div>
          ) : (
            selectedAssignment && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{selectedAssignment.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Users className="h-3.5 w-3.5 text-indigo-600" />
                        {roster.length || submissions.length} students
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {turnedInCount}/{submissions.length} turned in
                      </span>
                      {lateCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                          <Clock className="h-3.5 w-3.5" />
                          {lateCount} late
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleImportRoom()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                  >
                    <FolderPlus className="h-4 w-4" />
                    <span>Launch FairGrade Room from Assignment</span>
                  </button>
                </div>

                {/* Submissions Table */}
                {submissions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-4 text-xs text-slate-500">
                    No student submissions recorded for this assignment yet. You can still launch a
                    FairGrade Room above to invite students with a Room Code.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                          <th className="px-3.5 py-2.5">Student</th>
                          <th className="px-3.5 py-2.5">Status</th>
                          <th className="px-3.5 py-2.5">Attached Project Files</th>
                          <th className="px-3.5 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {submissions.map((sub) => (
                          <tr key={sub.id} className="hover:bg-slate-50/70">
                            <td className="px-3.5 py-2.5">
                              <p className="font-semibold text-slate-900">{sub.studentName}</p>
                              {sub.studentEmail && (
                                <p className="text-[11px] text-slate-500">{sub.studentEmail}</p>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${submissionBadgeClass(
                                  sub.state,
                                  sub.late,
                                )}`}
                              >
                                {submissionStateLabel(sub.state, sub.late)}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5">
                              {sub.attachments.length === 0 ? (
                                <span className="text-[11px] text-slate-400">
                                  No files attached
                                </span>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {sub.attachments.map((att) => {
                                    const safeHref = sanitizeHttpUrl(att.alternateLink);
                                    if (!safeHref) return null;
                                    return (
                                      <a
                                        key={att.id}
                                        href={safeHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                                      >
                                        <FileSpreadsheet className="h-3 w-3" />
                                        <span className="max-w-[170px] truncate">{att.title}</span>
                                        <ExternalLink className="h-3 w-3 shrink-0" />
                                      </a>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              {sub.attachments[0] ? (
                                <button
                                  type="button"
                                  onClick={() => handleImportRoom(sub.attachments[0].alternateLink)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-50"
                                >
                                  Audit in Room
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}
    </section>
  );
}
