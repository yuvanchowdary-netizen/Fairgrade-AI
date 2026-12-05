import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { CloudSetupModal } from './components/CloudSetupModal';
import { DemoModeDock, type DemoTourStep } from './components/DemoModeDock';
import type { ClassroomRoomImportPayload } from './components/GoogleClassroomPanel';
import { Header } from './components/Header';
import { LoginPage } from './components/LoginPage';
import { RoleSelectionPage } from './components/RoleSelectionPage';
import { SharedDocTracker } from './components/SharedDocTracker';
import { StudentBuddyRail } from './components/StudentBuddyRail';
import { StudentCheckInView } from './components/StudentCheckInView';
import { StudentJoinRoomPage } from './components/StudentJoinRoomPage';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TeacherReportView } from './components/TeacherReportView';
import { TeacherRosterPanel } from './components/TeacherRosterPanel';
import {
  buildSimulatedSlideActivity,
  fetchGoogleSlideEditHistory,
} from './services/driveTrackerService';
import {
  checkServerGeminiProxy,
  generateGradingReport,
  getEffectiveApiKey,
  isServerGeminiProxyActive,
} from './services/geminiService';
import {
  hydratePresenterModeFromUrl,
  isLocalhostDevice,
  lockPresenterDevice,
  unlockPresenterDevice,
} from './services/presenterModeService';
import {
  DEMO_GOOGLE_PROFILES,
  addManualStudentToRoom,
  appendCheckInToRoom,
  buildSampleRoomState,
  createProjectRoom,
  deleteProjectRoom,
  ensureSampleRoomExists,
  findRoomByCode,
  getGoogleOAuthToken,
  getStoredAuthSession,
  getStudentJoinedRoomCodes,
  isFirebaseConfigured,
  isLiveGoogleAuthAvailable,
  joinRoomAsStudent,
  normalizeRoomCode,
  publishRoomState,
  removeStudentFromRoom,
  saveAccountRole,
  signInWithDemoAccount,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuth,
  subscribeToRoom,
  subscribeToRoomDirectory,
  updateRoomAccessSettings,
  updateRoomSharedDoc,
  updateRoomStudentRole,
  updateRoomTeacherOverride,
} from './services/roomSyncService';
import {
  ALL_ROLES,
  type AccountRole,
  type AgeMode,
  type AuthUser,
  type CheckIn,
  type GradingReport,
  type RoomState,
  type SlideActivitySummary,
  type Student,
  type StudentRole,
  type TeacherOverride,
  type TeacherRoomTab,
} from './types';
import { ROLE_STYLES } from './utils/roleStyles';

function readRoomCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    const normalized = raw ? normalizeRoomCode(raw) : '';
    return normalized || null;
  } catch {
    return null;
  }
}

function syncRoomParamInUrl(roomCode: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history API restrictions.
  }
}

const DEMO_TEACHER_PROFILE = DEMO_GOOGLE_PROFILES[0];
const DEMO_STUDENT_PROFILE = DEMO_GOOGLE_PROFILES[1];

export function App() {
  const [isPresenterDevice, setIsPresenterDevice] = useState<boolean>(
    () => hydratePresenterModeFromUrl().unlocked,
  );
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => getStoredAuthSession());
  const [accountRole, setAccountRole] = useState<AccountRole | null>(
    () => getStoredAuthSession()?.accountRole ?? null,
  );
  const [isSelectingRole, setIsSelectingRole] = useState(false);

  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() =>
    readRoomCodeFromUrl(),
  );
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [allRooms, setAllRooms] = useState<RoomState[]>([]);

  const [teacherTab, setTeacherTab] = useState<TeacherRoomTab>('report');
  const [ageMode, setAgeMode] = useState<AgeMode>('secondary');

  const [report, setReport] = useState<GradingReport | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(() => Boolean(getEffectiveApiKey()));
  const [configVersion, setConfigVersion] = useState(0);
  const [syncMode, setSyncMode] = useState<'firestore' | 'local'>(() =>
    isFirebaseConfigured() ? 'firestore' : 'local',
  );

  const [oauthToken, setOauthToken] = useState<string>(() => getGoogleOAuthToken());
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isVerifyingAuth, setIsVerifyingAuth] = useState(false);
  const [isSyncingRole, setIsSyncingRole] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [joinRoomError, setJoinRoomError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [buddyCelebrationCount, setBuddyCelebrationCount] = useState(0);

  const verifyingAuthRef = useRef(false);
  const roleMutationSeqRef = useRef(0);
  const brandTapCountRef = useRef(0);
  const brandTapTimerRef = useRef<number | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3400);
  };

  const promptUnlockPresenterDevice = () => {
    if (isPresenterDevice) {
      showToast('Presenter Mode is already unlocked on this computer.');
      return;
    }
    const input = window.prompt('Enter Presenter Passcode to unlock Teacher/Student switching on this computer:');
    if (!input) return;
    if (unlockPresenterDevice(input)) {
      setIsPresenterDevice(true);
      showToast('Presenter Mode unlocked on this computer.');
    } else {
      showToast('Invalid presenter passcode.');
    }
  };

  const handleBrandSecretTap = () => {
    brandTapCountRef.current += 1;
    if (brandTapTimerRef.current) {
      window.clearTimeout(brandTapTimerRef.current);
    }
    if (brandTapCountRef.current >= 5) {
      brandTapCountRef.current = 0;
      promptUnlockPresenterDevice();
      return;
    }
    brandTapTimerRef.current = window.setTimeout(() => {
      brandTapCountRef.current = 0;
    }, 1800);
  };

  const handleLockPresenterMode = () => {
    if (isLocalhostDevice()) {
      showToast('Presenter Mode stays active automatically on localhost.');
      return;
    }
    lockPresenterDevice();
    setIsPresenterDevice(false);
    showToast('Presenter Mode locked on this browser.');
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        promptUnlockPresenterDevice();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPresenterDevice]);

  useEffect(() => {
    setHasApiKey(Boolean(getEffectiveApiKey()) || isServerGeminiProxyActive());
  }, [isApiKeyModalOpen]);

  useEffect(() => {
    void checkServerGeminiProxy().then((active) => {
      if (active) setHasApiKey(true);
    });
  }, []);

  useEffect(() => {
    return subscribeToAuth((user) => {
      // Do not clobber an active optimistic sign-in transition while Google popup is open.
      if (verifyingAuthRef.current) return;
      setCurrentUser(user);
      if (user) {
        setAccountRole((prev) => user.accountRole ?? prev);
      } else {
        setAccountRole(null);
        setActiveRoomCode(null);
        setRoomState(null);
        setIsSelectingRole(false);
      }
    });
  }, [configVersion]);

  useEffect(() => {
    return subscribeToRoomDirectory(currentUser, accountRole, (rooms) => {
      setAllRooms(rooms);
    });
  }, [currentUser, accountRole, configVersion]);

  useEffect(() => {
    if (!activeRoomCode) return;
    return subscribeToRoom(
      activeRoomCode,
      (incoming) => {
        setRoomState(incoming);
      },
      (mode) => setSyncMode(mode),
    );
  }, [activeRoomCode, configVersion]);

  // Seed ROOM-101 sample room lazily once for demo discoverability.
  useEffect(() => {
    ensureSampleRoomExists();
  }, []);

  const studentJoinedRooms = useMemo(() => {
    if (!currentUser) return [];
    const savedCodes = new Set(getStudentJoinedRoomCodes(currentUser.uid));
    return allRooms.filter(
      (room) =>
        savedCodes.has(room.roomCode) ||
        room.students.some(
          (s) =>
            (s.uid && s.uid === currentUser.uid) ||
            (s.email &&
              currentUser.email &&
              s.email.toLowerCase() === currentUser.email.toLowerCase()),
        ),
    );
  }, [allRooms, currentUser]);

  const lockedStudentId = useMemo(() => {
    if (accountRole !== 'student' || !currentUser || !roomState) return undefined;
    const match = roomState.students.find(
      (s) =>
        (s.uid && s.uid === currentUser.uid) ||
        (s.email &&
          currentUser.email &&
          s.email.toLowerCase() === currentUser.email.toLowerCase()),
    );
    return match?.id;
  }, [accountRole, currentUser, roomState]);

  const ensureStudentEnrolledOptimistically = (room: RoomState, user: AuthUser): RoomState => {
    const alreadyInRoom = room.students.some(
      (s) =>
        (s.uid && s.uid === user.uid) ||
        (s.email && user.email && s.email.toLowerCase() === user.email.toLowerCase()),
    );
    if (alreadyInRoom) return room;

    const starterRole: StudentRole = 'Researcher';
    const optimisticStudent: Student = {
      id: `stu-${user.uid.slice(0, 12)}-${Date.now().toString(36)}`,
      uid: user.uid,
      name: user.displayName,
      email: user.email,
      role: starterRole,
      avatarColor: ROLE_STYLES[starterRole].avatarBg,
      joinedAt: new Date().toISOString(),
    };
    const nextRoom: RoomState = {
      ...room,
      memberUids: Array.from(new Set([...(room.memberUids ?? []), user.uid])),
      students: [...room.students, optimisticStudent],
      updatedAt: new Date().toISOString(),
    };
    void joinRoomAsStudent({ roomCode: room.roomCode, user, role: starterRole });
    return nextRoom;
  };

  /**
   * Optimistic Google Sign-In:
   * - If live OAuth (Firebase or GIS) is configured, optimistically hydrates the shell while the
   *   popup handshake verifies in the background, rolling back cleanly to LoginPage on cancel/error.
   * - If OAuth is not configured yet, optimistically launches instant interactive mode instead of
   *   blocking presenters behind a setup wall.
   */
  const handleGoogleSignIn = async () => {
    setAuthError(null);

    if (!isLiveGoogleAuthAvailable()) {
      const demoUser = signInWithDemoAccount({
        displayName: DEMO_TEACHER_PROFILE.displayName,
        email: DEMO_TEACHER_PROFILE.email,
        presetUid: DEMO_TEACHER_PROFILE.uid,
      });
      setCurrentUser(demoUser);
      setAccountRole(null);
      setIsSelectingRole(true);
      showToast(
        'Instant Demo Session active — configure Firebase or Google OAuth anytime via Cloud Setup.',
      );
      return;
    }

    const previousUser = currentUser;
    const previousRole = accountRole;
    const optimisticShell: AuthUser = {
      uid: 'pending-google-auth',
      displayName: 'Google Account',
      email: 'Verifying session…',
      isSimulated: false,
      provider: isFirebaseConfigured() ? 'firebase-google' : 'google-gis',
      accountRole: previousRole ?? 'teacher',
    };

    verifyingAuthRef.current = true;
    setIsSigningIn(true);
    setIsVerifyingAuth(true);
    setCurrentUser(optimisticShell);
    setAccountRole(previousRole ?? 'teacher');
    setIsSelectingRole(false);

    const res = await signInWithGoogleAccount();
    verifyingAuthRef.current = false;
    setIsSigningIn(false);
    setIsVerifyingAuth(false);

    if (res.error || !res.user) {
      // Roll back optimistic shell cleanly.
      setCurrentUser(previousUser);
      setAccountRole(previousRole);
      setActiveRoomCode(null);
      setRoomState(null);
      setAuthError(res.error ?? 'Google Sign-In was cancelled.');
      return;
    }

    if (res.oauthToken) {
      setOauthToken(res.oauthToken);
    }
    setCurrentUser(res.user);
    setAccountRole(res.user.accountRole ?? null);
    setIsSelectingRole(!res.user.accountRole);
    showToast(`Verified Google account: ${res.user.displayName}`);
  };

  const handleInstantDemoLaunch = (role: AccountRole, openDemoRoom: boolean) => {
    setAuthError(null);
    const preset = role === 'teacher' ? DEMO_TEACHER_PROFILE : DEMO_STUDENT_PROFILE;
    const user = signInWithDemoAccount({
      displayName: preset.displayName,
      email: preset.email,
      presetUid: preset.uid,
      accountRole: role,
    });
    void saveAccountRole(user, role);

    setCurrentUser(user);
    setAccountRole(role);
    setIsSelectingRole(false);
    setReport(null);

    if (role === 'student' && pendingRoomCode) {
      setActiveRoomCode(null);
      setRoomState(null);
      showToast(`Signed in as ${user.displayName}. Ready to join ${pendingRoomCode}.`);
      return;
    }

    if (openDemoRoom) {
      const sampleRoom = ensureSampleRoomExists();
      const readyRoom =
        role === 'student' ? ensureStudentEnrolledOptimistically(sampleRoom, user) : sampleRoom;
      setActiveRoomCode(readyRoom.roomCode);
      setRoomState(readyRoom);
      if (role === 'teacher') {
        setTeacherTab('report');
      }
      syncRoomParamInUrl(readyRoom.roomCode);
      showToast(
        role === 'teacher'
          ? `Teacher view active in ${readyRoom.roomCode} — toggle Student in the header anytime.`
          : `Student view active as ${user.displayName} in ${readyRoom.roomCode} — Teacher grading hidden.`,
      );
    } else {
      setActiveRoomCode(null);
      setRoomState(null);
      syncRoomParamInUrl(null);
    }
  };

  const handleCustomDemoSignIn = (params: {
    displayName: string;
    email: string;
    presetUid?: string;
    chooseRoleNext?: boolean;
  }) => {
    setAuthError(null);
    const user = signInWithDemoAccount({
      displayName: params.displayName,
      email: params.email,
      presetUid: params.presetUid,
    });
    setCurrentUser(user);
    if (params.chooseRoleNext || !user.accountRole) {
      setAccountRole(null);
      setIsSelectingRole(true);
    } else {
      setAccountRole(user.accountRole);
      setIsSelectingRole(false);
    }
  };

  const handleSelectAccountRole = (role: AccountRole) => {
    if (!currentUser) return;
    const prevRole = accountRole;
    const updatedUser: AuthUser = { ...currentUser, accountRole: role };

    // Optimistic transition: update immediately without waiting on Firestore.
    setCurrentUser(updatedUser);
    setAccountRole(role);
    setIsSelectingRole(false);
    setActiveRoomCode(null);
    setRoomState(null);
    setReport(null);
    setJoinRoomError(null);
    syncRoomParamInUrl(null);
    showToast(
      role === 'teacher'
        ? 'Teacher workspace active — connect Google Classroom or manage project rooms.'
        : 'Student workspace active — enter a Room Code from your teacher to join.',
    );

    setIsSyncingRole(true);
    void saveAccountRole(updatedUser, role)
      .catch(() => {
        setAccountRole(prevRole);
        showToast('Could not save role preference to cloud.');
      })
      .finally(() => {
        setIsSyncingRole(false);
      });
  };

  /**
   * Zero-latency, context-preserving Teacher <-> Student switcher in the header.
   * Keeps the presenter inside the exact same project room so student check-ins can be
   * demonstrated live and immediately inspected in the Teacher Grading Report.
   */
  const handleInstantSwitchRole = (nextRole: AccountRole) => {
    if (!isPresenterDevice || !currentUser || accountRole === nextRole) return;

    const seq = ++roleMutationSeqRef.current;
    const prevRole = accountRole;
    const prevUser = currentUser;

    // Swap preset demo persona cleanly between Ms. Rivera (Teacher) and Maya Lin (Student),
    // while keeping custom-named or live Google accounts under their real identity.
    const isUsingPresetDemo =
      currentUser.uid === DEMO_TEACHER_PROFILE.uid || currentUser.uid === DEMO_STUDENT_PROFILE.uid;

    const nextUser: AuthUser = isUsingPresetDemo
      ? signInWithDemoAccount({
          displayName:
            nextRole === 'teacher'
              ? DEMO_TEACHER_PROFILE.displayName
              : DEMO_STUDENT_PROFILE.displayName,
          email:
            nextRole === 'teacher' ? DEMO_TEACHER_PROFILE.email : DEMO_STUDENT_PROFILE.email,
          presetUid: nextRole === 'teacher' ? DEMO_TEACHER_PROFILE.uid : DEMO_STUDENT_PROFILE.uid,
          accountRole: nextRole,
        })
      : { ...currentUser, accountRole: nextRole };

    setCurrentUser(nextUser);
    setAccountRole(nextRole);
    setIsSelectingRole(false);
    setJoinRoomError(null);

    if (nextRole === 'student') {
      setReport(null);
      if (roomState) {
        const enrolled = ensureStudentEnrolledOptimistically(roomState, nextUser);
        setRoomState(enrolled);
        showToast(
          `Switched to Student view (${nextUser.displayName}) in ${enrolled.roomCode} — grading reports hidden.`,
        );
      } else {
        showToast(`Switched to Student Lobby (${nextUser.displayName}).`);
      }
    } else {
      if (roomState) {
        setTeacherTab('report');
        showToast(`Switched to Teacher view in ${roomState.roomCode} — Grading Report unlocked.`);
      } else {
        showToast(`Switched to Teacher Dashboard (${nextUser.displayName}).`);
      }
    }

    setIsSyncingRole(true);
    void saveAccountRole(nextUser, nextRole)
      .catch(() => {
        if (roleMutationSeqRef.current !== seq) return;
        setCurrentUser(prevUser);
        setAccountRole(prevRole);
        showToast('Could not sync role change; reverted to previous view.');
      })
      .finally(() => {
        if (roleMutationSeqRef.current === seq) {
          setIsSyncingRole(false);
        }
      });
  };

  const handleJumpToDemoStep = async (step: DemoTourStep) => {
    if (!isPresenterDevice || !currentUser) return;
    const activeOrSample = roomState ?? ensureSampleRoomExists();

    if (step === 'classroom') {
      if (accountRole !== 'teacher') {
        handleInstantSwitchRole('teacher');
      }
      setActiveRoomCode(null);
      setRoomState(null);
      setReport(null);
      syncRoomParamInUrl(null);
      return;
    }

    if (step === 'join-lobby') {
      const codeHint = activeRoomCode ?? 'ROOM-101';
      if (accountRole !== 'student') {
        handleInstantSwitchRole('student');
      }
      setPendingRoomCode(codeHint);
      setActiveRoomCode(null);
      setRoomState(null);
      setReport(null);
      syncRoomParamInUrl(null);
      return;
    }

    if (step === 'student-checkin') {
      const isUsingPresetDemo =
        currentUser.uid === DEMO_TEACHER_PROFILE.uid ||
        currentUser.uid === DEMO_STUDENT_PROFILE.uid;
      const studentUser = isUsingPresetDemo
        ? signInWithDemoAccount({
            displayName: DEMO_STUDENT_PROFILE.displayName,
            email: DEMO_STUDENT_PROFILE.email,
            presetUid: DEMO_STUDENT_PROFILE.uid,
            accountRole: 'student',
          })
        : { ...currentUser, accountRole: 'student' as const };
      void saveAccountRole(studentUser, 'student');
      const ready = ensureStudentEnrolledOptimistically(activeOrSample, studentUser);
      setCurrentUser(studentUser);
      setAccountRole('student');
      setIsSelectingRole(false);
      setActiveRoomCode(ready.roomCode);
      setRoomState(ready);
      setReport(null);
      syncRoomParamInUrl(ready.roomCode);
      return;
    }

    if (step === 'teacher-report') {
      const isUsingPresetDemo =
        currentUser.uid === DEMO_TEACHER_PROFILE.uid ||
        currentUser.uid === DEMO_STUDENT_PROFILE.uid;
      const teacherUser = isUsingPresetDemo
        ? signInWithDemoAccount({
            displayName: DEMO_TEACHER_PROFILE.displayName,
            email: DEMO_TEACHER_PROFILE.email,
            presetUid: DEMO_TEACHER_PROFILE.uid,
            accountRole: 'teacher',
          })
        : { ...currentUser, accountRole: 'teacher' as const };
      void saveAccountRole(teacherUser, 'teacher');
      setCurrentUser(teacherUser);
      setAccountRole('teacher');
      setIsSelectingRole(false);
      setActiveRoomCode(activeOrSample.roomCode);
      setRoomState(activeOrSample);
      setTeacherTab('report');
      syncRoomParamInUrl(activeOrSample.roomCode);

      if (!report && !isGeneratingReport) {
        setIsGeneratingReport(true);
        const result = await generateGradingReport({
          projectName: activeOrSample.projectName,
          students: activeOrSample.students,
          checkIns: activeOrSample.checkIns,
          slideActivity: activeOrSample.slideActivity,
        });
        setReport(result);
        setIsGeneratingReport(false);
      }
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setOauthToken('');
    setCurrentUser(null);
    setAccountRole(null);
    setActiveRoomCode(null);
    setRoomState(null);
    setReport(null);
    setIsSelectingRole(false);
    setAuthError(null);
    setJoinRoomError(null);
    syncRoomParamInUrl(null);
  };

  const autoGenerateReportIfReady = (room: RoomState) => {
    if (room.students.length === 0 || room.checkIns.length === 0) return;
    setIsGeneratingReport(true);
    void generateGradingReport({
      projectName: room.projectName,
      students: room.students,
      checkIns: room.checkIns,
      slideActivity: room.slideActivity,
    })
      .then((res) => setReport(res))
      .finally(() => setIsGeneratingReport(false));
  };

  const handleOpenRoomAsTeacher = async (roomCode: string) => {
    const found = await findRoomByCode(roomCode);
    if (!found) {
      showToast(`Room ${roomCode} could not be loaded.`);
      return;
    }
    setActiveRoomCode(found.roomCode);
    setRoomState(found);
    setTeacherTab('report');
    setReport(null);
    syncRoomParamInUrl(found.roomCode);
    autoGenerateReportIfReady(found);
  };

  const handleLoadSampleRoom = async () => {
    const base = buildSampleRoomState('ROOM-101');
    const sample: RoomState = {
      ...base,
      teacherUid: currentUser?.uid ?? base.teacherUid,
      teacherName: currentUser?.displayName ?? base.teacherName,
      teacherEmail: currentUser?.email ?? base.teacherEmail,
    };
    setActiveRoomCode(sample.roomCode);
    setRoomState(sample);
    setTeacherTab('report');
    setReport(null);
    syncRoomParamInUrl(sample.roomCode);
    showToast('Opened sample class ROOM-101 (Renewable Energy Model).');
    void publishRoomState(sample);
    autoGenerateReportIfReady(sample);
  };

  const handleCreateRoom = async (params: {
    projectName: string;
    courseName?: string;
    sharedDocUrl?: string;
    customCode?: string;
  }) => {
    if (!currentUser) return;
    const created = await createProjectRoom({
      projectName: params.projectName,
      courseName: params.courseName,
      sharedDocUrl: params.sharedDocUrl,
      roomCode: params.customCode,
      teacher: currentUser,
    });
    setActiveRoomCode(created.roomCode);
    setRoomState(created);
    setTeacherTab('roster');
    setReport(null);
    syncRoomParamInUrl(created.roomCode);
    showToast(`Created room ${created.roomCode}. Share this code with your students to join.`);
  };

  const handleImportClassroomAssignment = async (payload: ClassroomRoomImportPayload) => {
    if (!currentUser) return;
    const rosterSource =
      payload.roster.length > 0
        ? payload.roster
        : payload.submissions.map((s) => ({
            userId: s.userId,
            name: s.studentName,
            email: s.studentEmail,
          }));

    const initialStudents: Student[] = rosterSource.map((person, index) => {
      const role = ALL_ROLES[index % ALL_ROLES.length];
      return {
        id: `gc-${person.userId}`,
        name: person.name,
        email: person.email,
        role,
        avatarColor: ROLE_STYLES[role].avatarBg,
        joinedAt: new Date().toISOString(),
      };
    });

    let initialSlideActivity: SlideActivitySummary | null = null;
    if (payload.primaryDocUrl) {
      if (payload.isDemo) {
        initialSlideActivity = buildSimulatedSlideActivity({
          url: payload.primaryDocUrl,
          students: initialStudents,
        });
      } else if (oauthToken) {
        const liveSlides = await fetchGoogleSlideEditHistory({
          url: payload.primaryDocUrl,
          oauthToken,
          students: initialStudents,
        });
        if (liveSlides.summary) {
          initialSlideActivity = liveSlides.summary;
        }
      }
    }

    const created = await createProjectRoom({
      projectName: payload.assignment.title,
      courseName: payload.course.name,
      classroomCourseId: payload.course.id,
      classroomCourseWorkId: payload.assignment.id,
      sharedDocUrl: payload.primaryDocUrl,
      teacher: currentUser,
      initialStudents,
      initialSlideActivity,
    });

    setActiveRoomCode(created.roomCode);
    setRoomState(created);
    setTeacherTab('report');
    setReport(null);
    syncRoomParamInUrl(created.roomCode);
    showToast(
      `Imported "${payload.assignment.title}" from ${payload.course.name} into Room ${created.roomCode}.`,
    );
  };

  const handleJoinRoomAsStudent = async (roomCode: string, role: StudentRole) => {
    if (!currentUser) return;
    setJoinRoomError(null);
    setIsJoiningRoom(true);
    const res = await joinRoomAsStudent({
      roomCode,
      user: currentUser,
      role,
    });
    setIsJoiningRoom(false);

    if (res.error || !res.room) {
      setJoinRoomError(res.error ?? 'Could not join that room.');
      return;
    }

    setActiveRoomCode(res.room.roomCode);
    setRoomState(res.room);
    setPendingRoomCode(null);
    syncRoomParamInUrl(res.room.roomCode);
    showToast(`Joined ${res.room.projectName} (${res.room.roomCode}) as ${role}.`);
  };

  const handleEnterExistingStudentRoom = async (roomCode: string) => {
    const found = await findRoomByCode(roomCode);
    if (!found) {
      setJoinRoomError(`Room ${roomCode} is no longer available.`);
      return;
    }
    setActiveRoomCode(found.roomCode);
    setRoomState(found);
    setJoinRoomError(null);
    syncRoomParamInUrl(found.roomCode);
  };

  const handleExitRoom = () => {
    setActiveRoomCode(null);
    setRoomState(null);
    setReport(null);
    setPendingRoomCode(null);
    syncRoomParamInUrl(null);
  };

  const handleAddStudent = (name: string, role: StudentRole, email?: string): Student => {
    const newStudent: Student = {
      id: `student-${Date.now()}`,
      name,
      role,
      avatarColor: ROLE_STYLES[role].avatarBg,
      email: email || `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}@school.edu`,
      joinedAt: new Date().toISOString(),
    };
    if (activeRoomCode && roomState) {
      const previous = roomState;
      setRoomState({ ...previous, students: [...previous.students, newStudent] });
      void addManualStudentToRoom(activeRoomCode, newStudent)
        .then((updated) => {
          if (updated) setRoomState(updated);
        })
        .catch(() => {
          setRoomState(previous);
          showToast('Failed to add student — changes reverted.');
        });
    }
    setReport(null);
    return newStudent;
  };

  const handleUpdateStudentRole = (studentId: string, role: StudentRole) => {
    if (!activeRoomCode || !roomState) return;
    const previous = roomState;
    setRoomState({
      ...previous,
      students: previous.students.map((s) =>
        s.id === studentId ? { ...s, role, avatarColor: ROLE_STYLES[role].avatarBg } : s,
      ),
    });
    setReport(null);
    void updateRoomStudentRole(activeRoomCode, studentId, role)
      .then((updated) => {
        if (updated) setRoomState(updated);
      })
      .catch(() => {
        setRoomState(previous);
        showToast('Failed to update role — changes reverted.');
      });
  };

  const handleRemoveStudent = (studentId: string) => {
    if (!activeRoomCode || !roomState) return;
    const previous = roomState;
    setRoomState({
      ...previous,
      students: previous.students.filter((s) => s.id !== studentId),
    });
    setReport(null);
    void removeStudentFromRoom(activeRoomCode, studentId)
      .then((updated) => {
        if (updated) setRoomState(updated);
      })
      .catch(() => {
        setRoomState(previous);
        showToast('Failed to remove student — changes reverted.');
      });
  };

  const handleAddCheckIn = (input: Omit<CheckIn, 'id' | 'timestamp'>) => {
    if (!activeRoomCode || !roomState) return;
    const previous = roomState;
    const entry: CheckIn = {
      ...input,
      id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    // Optimistic insert: check-in appears in Live Team Feed at 0ms.
    setRoomState({
      ...previous,
      checkIns: [...previous.checkIns, entry],
      updatedAt: entry.timestamp,
    });
    setReport(null);
    setBuddyCelebrationCount((c) => c + 1);
    void appendCheckInToRoom(activeRoomCode, entry)
      .then((updated) => {
        if (updated) setRoomState(updated);
      })
      .catch(() => {
        setRoomState(previous);
        showToast('Check-in could not be saved — rolled back.');
      });
  };

  const handleChangeDocUrl = (url: string) => {
    if (!activeRoomCode || !roomState) return;
    setRoomState({ ...roomState, sharedDocUrl: url });
    void updateRoomSharedDoc(activeRoomCode, { sharedDocUrl: url });
  };

  const handleUpdateSlideActivity = (summary: SlideActivitySummary | null) => {
    if (!activeRoomCode || !roomState) return;
    setRoomState({ ...roomState, slideActivity: summary });
    setReport(null);
    void updateRoomSharedDoc(activeRoomCode, { slideActivity: summary });
    if (summary) {
      showToast(
        `Synced ${summary.totalRevisions} ${summary.docType} revisions across ${summary.contributors.length} contributors.`,
      );
    }
  };

  const handleGenerateReport = async () => {
    if (!roomState) return;
    setIsGeneratingReport(true);
    const result = await generateGradingReport({
      projectName: roomState.projectName,
      students: roomState.students,
      checkIns: roomState.checkIns,
      slideActivity: roomState.slideActivity,
    });
    setReport(result);
    setIsGeneratingReport(false);
  };

  const handleUpdateOverride = (studentId: string, next: TeacherOverride) => {
    if (!activeRoomCode || !roomState) return;
    const previous = roomState;
    setRoomState({
      ...previous,
      overrides: { ...previous.overrides, [studentId]: next },
    });
    void updateRoomTeacherOverride(activeRoomCode, studentId, next)
      .then((updated) => {
        if (updated) setRoomState(updated);
      })
      .catch(() => {
        setRoomState(previous);
        showToast('Failed to save grade override — reverted.');
      });
  };

  const handleResetOverride = (studentId: string) => {
    if (!activeRoomCode || !roomState) return;
    const previous = roomState;
    const nextOverrides = { ...previous.overrides };
    delete nextOverrides[studentId];
    setRoomState({ ...previous, overrides: nextOverrides });
    void updateRoomTeacherOverride(activeRoomCode, studentId, null)
      .then((updated) => {
        if (updated) setRoomState(updated);
      })
      .catch(() => {
        setRoomState(previous);
        showToast('Failed to reset override — reverted.');
      });
  };

  const handleUpdateAccessSettings = (settings: {
    isLocked?: boolean;
    restrictToRoster?: boolean;
  }) => {
    if (!activeRoomCode || !roomState) return;
    const previous = roomState;
    setRoomState({
      ...previous,
      isLocked: settings.isLocked !== undefined ? settings.isLocked : previous.isLocked,
      restrictToRoster:
        settings.restrictToRoster !== undefined
          ? settings.restrictToRoster
          : previous.restrictToRoster,
    });
    showToast(
      settings.isLocked !== undefined
        ? settings.isLocked
          ? `Room ${activeRoomCode} locked — new joins blocked.`
          : `Room ${activeRoomCode} unlocked for student joins.`
        : settings.restrictToRoster
          ? `Roster-Only Mode enabled for ${activeRoomCode}.`
          : `Any signed-in student can now join ${activeRoomCode}.`,
    );
    void updateRoomAccessSettings(activeRoomCode, settings)
      .then((updated) => {
        if (updated) setRoomState(updated);
      })
      .catch(() => {
        setRoomState(previous);
        showToast('Failed to update room lock — reverted.');
      });
  };

  const handleDeleteActiveRoom = async () => {
    if (!activeRoomCode || activeRoomCode === 'ROOM-101') return;
    const deletedCode = activeRoomCode;
    await deleteProjectRoom(deletedCode);
    setActiveRoomCode(null);
    setRoomState(null);
    setReport(null);
    syncRoomParamInUrl(null);
    showToast(`Deleted project room ${deletedCode}.`);
  };

  const modals = (
    <>
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onKeyChanged={() => setHasApiKey(Boolean(getEffectiveApiKey()))}
      />
      <CloudSetupModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onConfigChanged={() => {
          setConfigVersion((v) => v + 1);
          setSyncMode(isFirebaseConfigured() ? 'firestore' : 'local');
          setAuthError(null);
        }}
      />
    </>
  );

  // Screen 1: Dedicated Optimistic Login Gate
  if (!currentUser) {
    return (
      <>
        <LoginPage
          isPresenterDevice={isPresenterDevice}
          pendingRoomCode={pendingRoomCode}
          authError={authError}
          isSigningIn={isSigningIn}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onInstantDemoLaunch={handleInstantDemoLaunch}
          onDemoSignIn={handleCustomDemoSignIn}
          onOpenCloudSetup={() => setIsCloudModalOpen(true)}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
          onBrandSecretTap={handleBrandSecretTap}
          hasApiKey={hasApiKey}
        />
        {modals}
      </>
    );
  }

  // Screen 2: Teacher vs Student Role Selection
  if (!accountRole || isSelectingRole) {
    return (
      <>
        <RoleSelectionPage
          user={currentUser}
          pendingRoomCode={pendingRoomCode}
          onSelectRole={handleSelectAccountRole}
          onSignOut={() => void handleSignOut()}
        />
        {modals}
      </>
    );
  }

  // Screen 3 & 4: Authenticated Role-Scoped Workspace + Instant Role Switcher + Demo Dock
  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      <Header
        currentUser={currentUser}
        accountRole={accountRole}
        isPresenterDevice={isPresenterDevice}
        isVerifyingAuth={isVerifyingAuth}
        isSyncingRole={isSyncingRole}
        activeRoomCode={activeRoomCode}
        projectName={roomState?.projectName}
        teacherTab={teacherTab}
        onChangeTeacherTab={setTeacherTab}
        ageMode={ageMode}
        onChangeAgeMode={setAgeMode}
        onInstantSwitchRole={handleInstantSwitchRole}
        onOpenRoleOnboarding={() => setIsSelectingRole(true)}
        onLockPresenterMode={handleLockPresenterMode}
        onBrandSecretTap={handleBrandSecretTap}
        onExitRoom={handleExitRoom}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onOpenCloudSetupModal={() => setIsCloudModalOpen(true)}
        hasApiKey={hasApiKey}
        isLiveAuth={isLiveGoogleAuthAvailable()}
        syncMode={syncMode}
        onSignOut={() => void handleSignOut()}
      />

      <main
        className={`mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8 ${
          isPresenterDevice ? 'pb-24' : 'pb-10'
        }`}
      >
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="no-print mb-5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900 shadow-xs"
          >
            {toastMessage}
          </div>
        )}

        {/* Cute Roaming Study Buddy Companion (Student Side Only) */}
        {accountRole === 'student' && (
          <StudentBuddyRail
            studentName={currentUser.displayName}
            ageMode={ageMode}
            inRoom={Boolean(activeRoomCode)}
            celebrationSignal={buddyCelebrationCount}
          />
        )}

        {/* Teacher Flow */}
        {accountRole === 'teacher' && !activeRoomCode && (
          <TeacherDashboard
            teacher={currentUser}
            rooms={allRooms}
            syncMode={syncMode}
            oauthToken={oauthToken}
            onOAuthTokenUpdated={setOauthToken}
            onOpenCloudSetup={() => setIsCloudModalOpen(true)}
            onCreateRoom={(params) => void handleCreateRoom(params)}
            onImportClassroomAssignment={(payload) => void handleImportClassroomAssignment(payload)}
            onOpenRoom={(code) => void handleOpenRoomAsTeacher(code)}
            onLoadSampleRoom={() => void handleLoadSampleRoom()}
          />
        )}

        {accountRole === 'teacher' && activeRoomCode && roomState && (
          <>
            {teacherTab !== 'roster' && (
              <div className="no-print">
                <SharedDocTracker
                  sharedDocUrl={roomState.sharedDocUrl}
                  slideActivity={roomState.slideActivity}
                  oauthToken={oauthToken}
                  students={roomState.students}
                  defaultCollapsed
                  onChangeDocUrl={handleChangeDocUrl}
                  onUpdateSlideActivity={handleUpdateSlideActivity}
                />
              </div>
            )}

            {teacherTab === 'report' && (
              <TeacherReportView
                roomCode={roomState.roomCode}
                projectName={roomState.projectName}
                students={roomState.students}
                checkIns={roomState.checkIns}
                slideActivity={roomState.slideActivity}
                report={report}
                isGenerating={isGeneratingReport}
                overrides={roomState.overrides}
                onGenerateReport={() => void handleGenerateReport()}
                onUpdateOverride={handleUpdateOverride}
                onResetOverride={handleResetOverride}
              />
            )}

            {teacherTab === 'feed' && (
              <StudentCheckInView
                ageMode="secondary"
                students={roomState.students}
                checkIns={roomState.checkIns}
                currentUser={currentUser}
                readOnlyFeed
                onAddStudent={handleAddStudent}
                onAddCheckIn={handleAddCheckIn}
              />
            )}

            {teacherTab === 'roster' && (
              <TeacherRosterPanel
                room={roomState}
                checkIns={roomState.checkIns}
                onAddStudent={handleAddStudent}
                onUpdateStudentRole={handleUpdateStudentRole}
                onRemoveStudent={handleRemoveStudent}
                onUpdateAccessSettings={handleUpdateAccessSettings}
                onDeleteRoom={() => void handleDeleteActiveRoom()}
              />
            )}
          </>
        )}

        {/* Student Flow (Strictly isolated from Teacher Grading Reports & Overrides) */}
        {accountRole === 'student' && !activeRoomCode && (
          <StudentJoinRoomPage
            studentUser={currentUser}
            ageMode={ageMode}
            initialRoomCode={pendingRoomCode}
            joinedRooms={studentJoinedRooms}
            isJoining={isJoiningRoom}
            joinError={joinRoomError}
            onJoinRoom={(code, role) => void handleJoinRoomAsStudent(code, role)}
            onEnterExistingRoom={(code) => void handleEnterExistingStudentRoom(code)}
          />
        )}

        {accountRole === 'student' && activeRoomCode && roomState && (
          <>
            <div className="no-print">
              <SharedDocTracker
                sharedDocUrl={roomState.sharedDocUrl}
                slideActivity={roomState.slideActivity}
                oauthToken={oauthToken}
                students={roomState.students}
                defaultCollapsed
                onChangeDocUrl={handleChangeDocUrl}
                onUpdateSlideActivity={handleUpdateSlideActivity}
              />
            </div>

            <StudentCheckInView
              ageMode={ageMode}
              students={roomState.students}
              checkIns={roomState.checkIns}
              currentUser={currentUser}
              lockedStudentId={lockedStudentId}
              onUpdateStudentRole={handleUpdateStudentRole}
              onAddStudent={handleAddStudent}
              onAddCheckIn={handleAddCheckIn}
            />
          </>
        )}
      </main>

      {isPresenterDevice && (
        <DemoModeDock
          accountRole={accountRole}
          activeRoomCode={activeRoomCode}
          teacherTab={teacherTab}
          onJumpToStep={(step) => void handleJumpToDemoStep(step)}
        />
      )}

      {modals}
    </div>
  );
}

export default App;
