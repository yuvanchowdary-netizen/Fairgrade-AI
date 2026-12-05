import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  MessageSquareHeart,
  Mic,
  MicOff,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UploadCloud,
  UserPlus,
  X,
} from 'lucide-react';
import { generateSmartNudge, runGenuineProofAudit } from '../services/geminiService';
import {
  ALL_ROLES,
  type AgeMode,
  type AuthUser,
  type CheckIn,
  type ProofAttachment,
  type Student,
  type StudentRole,
} from '../types';
import { formatRelativeDay, formatTimestamp } from '../utils/dateFormat';
import { ROLE_STYLES, countWords, getInitials } from '../utils/roleStyles';
import { sanitizeHttpUrl } from '../utils/security';
import { ProjectRoleIcon } from './RoleIcon';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
}

interface StudentCheckInViewProps {
  ageMode: AgeMode;
  students: Student[];
  checkIns: CheckIn[];
  currentUser: AuthUser | null;
  lockedStudentId?: string;
  readOnlyFeed?: boolean;
  onUpdateStudentRole?: (studentId: string, role: StudentRole) => void;
  onAddStudent: (name: string, role: StudentRole) => Student;
  onAddCheckIn: (checkIn: Omit<CheckIn, 'id' | 'timestamp'>) => void;
}

interface PendingNudge {
  question: string;
  source: 'gemini' | 'simulated';
}

interface DroppedFilePreview {
  fileName: string;
  fileSize: number;
  fileMimeType: string;
  fileDataUrl: string;
  fileBase64: string;
  isImage: boolean;
  isPdf: boolean;
  textSnippet?: string;
}

const ACCEPTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.txt', '.md'];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isSupportedProofFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/webp' ||
    mime === 'application/pdf' ||
    mime === 'text/plain' ||
    mime === 'text/markdown'
  ) {
    return true;
  }
  return ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext));
}

export function StudentCheckInView({
  ageMode,
  students,
  checkIns,
  currentUser,
  lockedStudentId,
  readOnlyFeed = false,
  onUpdateStudentRole,
  onAddStudent,
  onAddCheckIn,
}: StudentCheckInViewProps) {
  const isPrimary = ageMode === 'primary';

  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id ?? '');
  const [showNewStudentForm, setShowNewStudentForm] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentRole, setNewStudentRole] = useState<StudentRole>('Fact Finder');

  // Micro check-in form state
  const [summary, setSummary] = useState('');
  const [proofLink, setProofLink] = useState('');
  const [droppedFile, setDroppedFile] = useState<DroppedFilePreview | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [targetTeammate, setTargetTeammate] = useState('Team Overall');
  const [teamworkFeedback, setTeamworkFeedback] = useState('');

  // Voice-to-text state
  const [isListening, setIsListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Smart AI Nudge & Proof Audit state
  const [isCheckingNudge, setIsCheckingNudge] = useState(false);
  const [isAuditingProof, setIsAuditingProof] = useState(false);
  const [pendingNudge, setPendingNudge] = useState<PendingNudge | null>(null);
  const [clarificationText, setClarificationText] = useState('');
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);

  // Feed filter & lightbox
  const [feedFilterStudentId, setFeedFilterStudentId] = useState<string>('all');
  const [lightboxImage, setLightboxImage] = useState<{ url: string; caption: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (lockedStudentId) {
      setSelectedStudentId(lockedStudentId);
      return;
    }
    if (!currentUser) return;
    const match = students.find(
      (s) =>
        (s.uid && s.uid === currentUser.uid) ||
        (s.email && s.email.toLowerCase() === currentUser.email.toLowerCase()) ||
        currentUser.displayName.toLowerCase().includes(s.name.toLowerCase()),
    );
    if (match) {
      setSelectedStudentId(match.id);
    }
  }, [currentUser, students, lockedStudentId]);

  const activeStudent = useMemo(() => {
    if (lockedStudentId) {
      return students.find((s) => s.id === lockedStudentId) ?? null;
    }
    return students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null;
  }, [students, selectedStudentId, lockedStudentId]);

  const wordCount = countWords(summary);

  const sortedCheckIns = useMemo(() => {
    const filtered =
      feedFilterStudentId === 'all'
        ? checkIns
        : checkIns.filter((c) => c.studentId === feedFilterStudentId);
    return [...filtered].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [checkIns, feedFilterStudentId]);

  const checkInCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const ci of checkIns) {
      map.set(ci.studentId, (map.get(ci.studentId) ?? 0) + 1);
    }
    return map;
  }, [checkIns]);

  const toggleVoiceCheckIn = () => {
    setVoiceMessage(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as SpeechRecognitionWindow;
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceMessage(
        'Voice dictation is not supported in this browser (try Chrome or Edge), or type your update below.',
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    const basePrefix = summary.trim() ? `${summary.trim()} ` : '';

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0]?.transcript ?? '';
      }
      setSummary(`${basePrefix}${transcript}`.trimStart());
      if (pendingNudge) setPendingNudge(null);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      setVoiceMessage(`Mic stopped (${event.error}). You can keep typing or try again.`);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStudentName.trim();
    if (!trimmed) return;
    const created = onAddStudent(trimmed, newStudentRole);
    setSelectedStudentId(created.id);
    setNewStudentName('');
    setShowNewStudentForm(false);
    setPendingNudge(null);
  };

  const processSelectedFile = (file: File) => {
    setFileError(null);
    if (!isSupportedProofFile(file)) {
      setFileError('Please drop a PNG, JPG, WEBP image, PDF document, or TXT/MD notes file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const mime =
        file.type ||
        (file.name.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : file.name.toLowerCase().endsWith('.md') || file.name.toLowerCase().endsWith('.txt')
            ? 'text/plain'
            : 'image/png');

      const isImage = mime.startsWith('image/');
      const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

      let textSnippet: string | undefined;
      if (!isImage && !isPdf) {
        try {
          textSnippet = atob(base64).slice(0, 260);
        } catch {
          textSnippet = undefined;
        }
      }

      setDroppedFile({
        fileName: file.name,
        fileSize: file.size,
        fileMimeType: mime,
        fileDataUrl: dataUrl,
        fileBase64: base64,
        isImage,
        isPdf,
        textSnippet,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processSelectedFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const clearFile = () => {
    setDroppedFile(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const resetForm = () => {
    setSummary('');
    setProofLink('');
    clearFile();
    setRating(5);
    setTargetTeammate('Team Overall');
    setTeamworkFeedback('');
    setPendingNudge(null);
    setClarificationText('');
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
  };

  const commitCheckIn = async (clarification?: string, nudgeQuestion?: string) => {
    if (!activeStudent) return;

    const safeProofLink = sanitizeHttpUrl(proofLink) ?? undefined;

    const proof: ProofAttachment = {
      link: safeProofLink,
      imageUrl: droppedFile?.isImage ? droppedFile.fileDataUrl : undefined,
      imageName: droppedFile?.isImage ? droppedFile.fileName : undefined,
      fileDataUrl: droppedFile?.fileDataUrl,
      fileBase64: droppedFile?.fileBase64,
      fileName: droppedFile?.fileName,
      fileMimeType: droppedFile?.fileMimeType,
      fileSize: droppedFile?.fileSize,
      textSnippet: droppedFile?.textSnippet,
    };

    let proofAudit = undefined;
    if (droppedFile) {
      setIsAuditingProof(true);
      proofAudit = await runGenuineProofAudit({
        studentName: activeStudent.name,
        role: activeStudent.role,
        summary: clarification ? `${summary.trim()} (${clarification.trim()})` : summary.trim(),
        proof,
      });
      setIsAuditingProof(false);
    }

    onAddCheckIn({
      studentId: activeStudent.id,
      studentName: activeStudent.name,
      role: activeStudent.role,
      summary: summary.trim(),
      clarification: clarification?.trim() ? clarification.trim() : undefined,
      proof,
      proofAudit,
      teamwork: {
        rating,
        targetTeammate,
        feedback: teamworkFeedback.trim() || 'Checked in and shared progress with the group.',
      },
      nudgeQuestion,
      authorUid: currentUser?.uid ?? activeStudent.uid,
      authorEmail: currentUser?.email ?? activeStudent.email,
      authorVerified: Boolean(currentUser && !currentUser.isSimulated),
    });

    const savedName = activeStudent.name;
    resetForm();
    setSubmitBanner(
      proofAudit
        ? `Check-in & AI Proof Audit saved for ${savedName}!`
        : `Check-in logged for ${savedName}!`,
    );
    setTimeout(() => setSubmitBanner(null), 4000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent || !summary.trim()) return;

    if (wordCount < 8 && !pendingNudge) {
      setIsCheckingNudge(true);
      const nudge = await generateSmartNudge({
        studentName: activeStudent.name,
        role: activeStudent.role,
        draftText: summary.trim(),
      });
      setIsCheckingNudge(false);
      setPendingNudge(nudge);
      return;
    }

    await commitCheckIn();
  };

  const handleSaveWithClarification = async () => {
    if (!clarificationText.trim()) return;
    await commitCheckIn(clarificationText, pendingNudge?.question);
  };

  const teammateOptions = useMemo(() => {
    const others = students.filter((s) => s.id !== activeStudent?.id).map((s) => s.name);
    return ['Team Overall', ...others];
  }, [students, activeStudent]);

  return (
    <div className="space-y-8">
      {/* Top Grid: Student Identity + Check-In Form (Hidden for Teachers in read-only monitor mode) */}
      {!readOnlyFeed && (
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Identity & Teammates */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {lockedStudentId
                  ? isPrimary
                    ? '1. Your Team & Role'
                    : '1. Signed-In Identity & Team'
                  : isPrimary
                    ? '1. Who Are You?'
                    : '1. Student & Role'}
              </h2>
              <p className="text-xs text-slate-500">
                {lockedStudentId
                  ? 'Check-ins are tied to your verified signed-in account'
                  : isPrimary
                    ? 'Tap your name or add a teammate'
                    : 'Select your profile or add a teammate'}
              </p>
            </div>
            {!lockedStudentId && (
              <button
                type="button"
                onClick={() => setShowNewStudentForm((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{isPrimary ? 'Add Friend' : 'Add Student'}</span>
              </button>
            )}
          </div>

          {!lockedStudentId && showNewStudentForm && (
            <form
              onSubmit={handleCreateStudent}
              className="mt-4 space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-900">New Group Member</span>
                <button
                  type="button"
                  onClick={() => setShowNewStudentForm(false)}
                  className="text-slate-400 hover:text-slate-600"
                  aria-label="Close new student form"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                value={newStudentName}
                onChange={(e) => setNewStudentName(e.target.value)}
                placeholder="Student first name (e.g., Sofia)"
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              <div className="flex gap-2">
                <select
                  value={newStudentRole}
                  onChange={(e) => setNewStudentRole(e.target.value as StudentRole)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  aria-label="New student role"
                >
                  {ALL_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
            </form>
          )}

          {lockedStudentId && activeStudent && onUpdateStudentRole && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wide text-emerald-800 uppercase">
                  Signed in as you
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  {checkInCountByStudent.get(activeStudent.id) ?? 0} check-ins
                </span>
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900">{activeStudent.name}</p>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${ROLE_STYLES[activeStudent.role].badgeBg} ${ROLE_STYLES[activeStudent.role].badgeText} ${ROLE_STYLES[activeStudent.role].badgeBorder}`}
                >
                  <ProjectRoleIcon role={activeStudent.role} className="h-3.5 w-3.5" />
                </span>
                <label
                  htmlFor="locked-student-role-select"
                  className="text-[11px] font-semibold text-slate-600"
                >
                  Your Role:
                </label>
                <select
                  id="locked-student-role-select"
                  value={activeStudent.role}
                  onChange={(e) =>
                    onUpdateStudentRole(activeStudent.id, e.target.value as StudentRole)
                  }
                  className="flex-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
                >
                  {ALL_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="mt-4 space-y-2.5">
            {lockedStudentId && (
              <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                Team Roster ({students.length})
              </p>
            )}
            {students.map((student) => {
              const isSelected = activeStudent?.id === student.id;
              const style = ROLE_STYLES[student.role];
              const count = checkInCountByStudent.get(student.id) ?? 0;

              if (lockedStudentId) {
                return (
                  <div
                    key={student.id}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 ${
                      isSelected
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${style.avatarBg}`}
                      >
                        {getInitials(student.name)}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {student.name}
                          {isSelected && (
                            <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              You
                            </span>
                          )}
                        </p>
                        <span
                          className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                        >
                          <ProjectRoleIcon role={student.role} className="h-3 w-3" />
                          {student.role}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-600">
                      {count} {count === 1 ? 'log' : 'logs'}
                    </span>
                  </div>
                );
              }

              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => {
                    setSelectedStudentId(student.id);
                    setPendingNudge(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/15'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${style.avatarBg}`}
                    >
                      {getInitials(student.name)}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{student.name}</p>
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dotColor}`} />
                        {student.role}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                      {count} {count === 1 ? 'log' : 'logs'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right Column: 2-Minute Micro Check-In Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isPrimary ? '2. Tell Us What You Did Today!' : '2. 2-Minute Micro Check-In'}
              </h2>
              <p className="text-xs text-slate-500">
                Checking in as{' '}
                <span className="font-semibold text-slate-800">
                  {activeStudent ? `${activeStudent.name} (${activeStudent.role})` : 'Select a student'}
                </span>
              </p>
            </div>
            {submitBanner && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitBanner}
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-5">
            {/* Progress Text + Voice Check-In Mic */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="checkin-summary"
                  className="block text-sm font-semibold text-slate-800"
                >
                  {isPrimary
                    ? 'What did you make, draw, or learn today?'
                    : 'What did you complete today?'}
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleVoiceCheckIn}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      isListening
                        ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700'
                        : isPrimary
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" />
                        <span>Stop Voice</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5 text-indigo-600" />
                        <span>Voice Check-In</span>
                      </>
                    )}
                  </button>

                  <span
                    className={`text-xs font-medium ${
                      wordCount === 0
                        ? 'text-slate-400'
                        : wordCount < 8
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                    }`}
                  >
                    {wordCount} {wordCount === 1 ? 'word' : 'words'}
                  </span>
                </div>
              </div>

              <textarea
                id="checkin-summary"
                rows={3}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  if (pendingNudge) setPendingNudge(null);
                }}
                placeholder={
                  isPrimary
                    ? 'Tap Voice Check-In or type here! e.g., I drew the wind turbine on our poster and wrote 3 fun facts...'
                    : 'e.g., Added 3 solar efficiency comparison charts on slides 4–6 using NREL data...'
                }
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />

              {voiceMessage && (
                <p className="mt-1 text-xs font-medium text-amber-700">{voiceMessage}</p>
              )}
            </div>

            {/* Smart AI Nudge Box */}
            {isCheckingNudge && (
              <div className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-800">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>FairGrade Coach is checking if a quick detail would help your teacher...</span>
              </div>
            )}

            {pendingNudge && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 shadow-xs">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="flex-1 space-y-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold tracking-wide text-amber-900 uppercase">
                          Quick AI Follow-Up
                        </span>
                        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                          {pendingNudge.source === 'gemini' ? 'Gemini AI' : 'Simulated Coach'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-900">
                        {pendingNudge.question}
                      </p>
                    </div>

                    <input
                      type="text"
                      value={clarificationText}
                      onChange={(e) => setClarificationText(e.target.value)}
                      placeholder="Type one quick detail so you get full credit..."
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                      autoFocus
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveWithClarification}
                        disabled={!clarificationText.trim() || isAuditingProof}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Save Clarified Check-In
                      </button>
                      <button
                        type="button"
                        onClick={() => void commitCheckIn(undefined, pendingNudge.question)}
                        disabled={isAuditingProof}
                        className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-amber-100"
                      >
                        Submit As-Is
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Multimodal Proof of Work (Link + HTML5 Drag-and-Drop Dropzone) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {isPrimary
                    ? 'Show Your Work! (Picture or File)'
                    : 'Proof of Work & AI File Verification'}
                </p>
                <p className="text-xs text-slate-500">
                  {isPrimary
                    ? 'Drop a photo of your poster/model, a PDF, or paste a Google Slides link.'
                    : 'Link a Google Doc/Slide or drag-and-drop an image, PDF, or notes file for Gemini Proof Audit.'}
                </p>
              </div>

              <div className="relative">
                <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="proof-link"
                  type="url"
                  value={proofLink}
                  onChange={(e) => setProofLink(e.target.value)}
                  placeholder="Optional Google Doc / Slide link (https://docs.google.com/...)"
                  aria-label="Proof of work Google Docs or Slides link"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {/* HTML5 Drag-and-Drop Dropzone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                aria-label="Drag and drop proof of work file"
                className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition ${
                  isDragging
                    ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/20'
                    : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/30'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,text/markdown,.png,.jpg,.jpeg,.webp,.pdf,.txt,.md"
                  onChange={handleFileInputChange}
                  className="hidden"
                  id="proof-dropzone-input"
                />
                <UploadCloud
                  className={`mx-auto h-7 w-7 ${
                    isDragging ? 'text-indigo-600' : 'text-slate-400'
                  }`}
                />
                <p className="mt-1.5 text-xs font-semibold text-slate-700">
                  {isDragging
                    ? 'Drop file here to attach for Gemini Proof Audit'
                    : isPrimary
                      ? 'Drop a photo or file here, or click to pick one'
                      : 'Drag & drop a file here, or click to browse'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Supports PNG, JPG, WEBP photos, PDF documents, and TXT / Markdown notes
                </p>
              </div>

              {fileError && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {fileError}
                </p>
              )}

              {droppedFile && (
                <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-white p-3">
                  {droppedFile.isImage ? (
                    <img
                      src={droppedFile.fileDataUrl}
                      alt={droppedFile.fileName}
                      className="h-16 w-24 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border ${
                        droppedFile.isPdf
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-sky-200 bg-sky-50 text-sky-700'
                      }`}
                    >
                      <FileText className="h-6 w-6" />
                      <span className="mt-0.5 text-[9px] font-extrabold uppercase">
                        {droppedFile.isPdf ? 'PDF' : 'NOTES'}
                      </span>
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {droppedFile.fileName}
                      </p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {formatFileSize(droppedFile.fileSize)}
                      </span>
                    </div>
                    {droppedFile.textSnippet ? (
                      <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">
                        &ldquo;{droppedFile.textSnippet}&rdquo;
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-emerald-700">
                        Ready for Gemini multimodal Genuine Proof Audit on submit
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={clearFile}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                    aria-label="Remove attached file"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Teamwork Pulse */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquareHeart className="h-4 w-4 text-indigo-600" />
                  <span className="text-sm font-semibold text-slate-800">
                    {isPrimary ? 'How Was Your Team Today?' : 'Teamwork Pulse'}
                  </span>
                </div>
                <div className="flex items-center gap-1" role="group" aria-label="Teamwork star rating">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRating(value)}
                      aria-pressed={value <= rating}
                      className="rounded p-0.5 transition hover:scale-110"
                      aria-label={`Rate ${value} out of 5 stars`}
                    >
                      <Star
                        className={`h-5 w-5 ${
                          value <= rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-1.5 text-xs font-semibold text-slate-600">{rating}/5</span>
                </div>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <select
                  value={targetTeammate}
                  onChange={(e) => setTargetTeammate(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
                  aria-label="Teammate being rated"
                >
                  {teammateOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={teamworkFeedback}
                  onChange={(e) => setTeamworkFeedback(e.target.value)}
                  placeholder={
                    isPrimary
                      ? 'Say something kind about a teammate...'
                      : '1-sentence shoutout or collaboration note...'
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none sm:col-span-2"
                />
              </div>
            </div>

            {isAuditingProof && (
              <div className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-xs font-semibold text-indigo-800">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>Running Gemini Genuine Proof Audit on uploaded file…</span>
              </div>
            )}

            {!pendingNudge && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!activeStudent || !summary.trim() || isCheckingNudge || isAuditingProof}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-transform hover:bg-indigo-700 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {droppedFile
                      ? 'Submit & Audit Proof'
                      : isPrimary
                        ? 'Send My Check-In!'
                        : 'Submit Check-In'}
                  </span>
                </button>
              </div>
            )}
          </form>
        </section>
      </div>
      )}

      {/* Live Team Feed */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Live Team Feed ({sortedCheckIns.length})
            </h2>
            <p className="text-xs text-slate-500">
              Your team&apos;s check-ins, verified work attachments, and project photos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFeedFilterStudentId('all')}
              aria-pressed={feedFilterStudentId === 'all'}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                feedFilterStudentId === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All ({checkIns.length})
            </button>
            {students.map((student) => (
              <button
                key={student.id}
                type="button"
                onClick={() => setFeedFilterStudentId(student.id)}
                aria-pressed={feedFilterStudentId === student.id}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  feedFilterStudentId === student.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {student.name}
              </button>
            ))}
          </div>
        </div>

        {sortedCheckIns.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No check-ins logged yet for this selection.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {sortedCheckIns.map((ci) => {
              const style = ROLE_STYLES[ci.role];
              const isNonImageFile = Boolean(ci.proof.fileName && !ci.proof.imageUrl);

              return (
                <article key={ci.id} className="flex gap-3.5 py-4 first:pt-1 last:pb-1">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${style.avatarBg}`}
                  >
                    {getInitials(ci.studentName)}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{ci.studentName}</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                        >
                          <ProjectRoleIcon role={ci.role} className="h-3 w-3" />
                          {ci.role}
                        </span>
                        {ci.authorVerified && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <ShieldCheck className="h-3 w-3" />
                            Google Verified
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-600">
                        {formatRelativeDay(ci.timestamp)} &bull; {formatTimestamp(ci.timestamp)}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-800">{ci.summary}</p>

                    {ci.clarification && (
                      <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-900">
                        <span className="font-semibold">AI Nudge Clarified: </span>
                        {ci.clarification}
                      </div>
                    )}

                    {/* AI Proof Audit Badge */}
                    {ci.proofAudit && (
                      <div
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          ci.proofAudit.verified
                            ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                            : 'border-amber-200 bg-amber-50/90 text-amber-950'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-bold">
                            {ci.proofAudit.verified ? (
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                            )}
                            AI Proof Audit: {ci.proofAudit.verified ? 'Verified' : 'Needs Review'}
                          </span>
                          <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold">
                            Confidence: {ci.proofAudit.confidence}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-snug opacity-90">
                          {ci.proofAudit.auditNote}
                        </p>
                      </div>
                    )}

                    {/* Proof of Work Previews */}
                    {(ci.proof.link || ci.proof.imageUrl || isNonImageFile) && (
                      <div className="flex flex-wrap items-start gap-3 pt-1">
                        {sanitizeHttpUrl(ci.proof.link) && (
                          <a
                            href={sanitizeHttpUrl(ci.proof.link) ?? undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-50"
                          >
                            <Link2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="max-w-[200px] truncate sm:max-w-[260px]">
                              {ci.proof.link}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}

                        {ci.proof.imageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                url: ci.proof.imageUrl!,
                                caption: `${ci.studentName} — ${ci.proof.imageName ?? 'Physical Proof Photo'}`,
                              })
                            }
                            className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pr-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50"
                          >
                            <img
                              src={ci.proof.imageUrl}
                              alt={ci.proof.imageName ?? 'Student project attachment'}
                              className="h-14 w-20 rounded-lg border border-slate-200 bg-white object-cover"
                            />
                            <div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 group-hover:text-indigo-700">
                                <Camera className="h-3.5 w-3.5 text-amber-600" />
                                Physical Proof Photo
                              </span>
                              <p className="max-w-[170px] truncate text-[11px] text-slate-500">
                                {ci.proof.imageName ?? 'Click to inspect'}
                              </p>
                            </div>
                          </button>
                        )}

                        {isNonImageFile && (
                          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                            <FileText className="h-4 w-4 text-rose-600" />
                            <div>
                              <p className="font-semibold text-slate-800">{ci.proof.fileName}</p>
                              {ci.proof.fileSize && (
                                <p className="text-[10px] text-slate-500">
                                  {formatFileSize(ci.proof.fileSize)}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Teamwork Pulse Pill */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {ci.teamwork.rating}/5
                      </span>
                      <span>
                        <strong className="font-semibold text-slate-700">
                          {ci.teamwork.targetTeammate}:
                        </strong>{' '}
                        &ldquo;{ci.teamwork.feedback}&rdquo;
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Lightbox Modal for Photo Proof */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setLightboxImage(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setLightboxImage(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Image proof preview"
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <p className="text-sm font-semibold text-slate-900">{lightboxImage.caption}</p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close image preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-slate-100 p-4">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.caption}
                className="mx-auto max-h-[70vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
