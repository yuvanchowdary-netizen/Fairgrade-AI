import { useEffect, useMemo, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { CloudSetupModal } from './components/CloudSetupModal';
import type { ClassroomRoomImportPayload } from './components/GoogleClassroomPanel';
import { Header } from './components/Header';
import { LoginPage } from './components/LoginPage';
import { RoleSelectionPage } from './components/RoleSelectionPage';
import { SharedDocTracker } from './components/SharedDocTracker';
import { StudentCheckInView } from './components/StudentCheckInView';
import { StudentJoinRoomPage } from './components/StudentJoinRoomPage';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TeacherReportView } from './components/TeacherReportView';
import { TeacherRosterPanel } from './components/TeacherRosterPanel';
import {
  buildSimulatedSlideActivity,
  fetchGoogleSlideEditHistory,
} from './services/driveTrackerService';
import { generateGradingReport, getEffectiveApiKey } from './services/geminiService';
import {
  addManualStudentToRoom,
  appendCheckInToRoom,
  buildSampleRoomState,
  createProjectRoom,
  deleteProjectRoom,
  ensureSampleRoomExists,
  findRoomByCode,
  getGoogleOAuthToken,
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

export function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [accountRole, setAccountRole] = useState<AccountRole | null>(null);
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
  const [authError, setAuthError] = useState<string | null>(null);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [joinRoomError, setJoinRoomError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3600);
  };

  useEffect(() => {
    setHasApiKey(Boolean(getEffectiveApiKey()));
  }, [isApiKeyModalOpen]);

  useEffect(() => {
    return subscribeToAuth((user) => {
      setCurrentUser(user);
      if (user) {
        setAccountRole(user.accountRole ?? null);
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

  const studentJoinedRooms = useMemo(() => {
    if (!currentUser) return [];
    const savedCodes = new Set(getStudentJoinedRoomCodes(currentUser.uid));
    return allRooms.filter(
      (room) =>
        savedCodes.has(room.roomCode) ||
        room.students.some(
          (s) =>
            (s.uid && s.uid === currentUser.uid) ||
            (s.email && currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase()),
        ),
    );
  }, [allRooms, currentUser]);

  const lockedStudentId = useMemo(() => {
    if (accountRole !== 'student' || !currentUser || !roomState) return undefined;
    const match = roomState.students.find(
      (s) =>
        (s.uid && s.uid === currentUser.uid) ||
        (s.email && currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase()),
    );
    return match?.id;
  }, [accountRole, currentUser, roomState]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    const res = await signInWithGoogleAccount();
    setIsSigningIn(false);

    if (res.needsSetup) {
      setAuthError(res.error ?? 'Configure Google Sign-In in Setup first.');
      setIsCloudModalOpen(true);
      return;
    }

    if (res.error || !res.user) {
      setAuthError(res.error ?? 'Google Sign-In failed.');
      return;
    }

    if (res.oauthToken) {
      setOauthToken(res.oauthToken);
    }
    setCurrentUser(res.user);
    setAccountRole(res.user.accountRole ?? null);
    setIsSelectingRole(!res.user.accountRole);
    showToast(`Signed in as ${res.user.displayName}`);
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

  const handleQuickPresetSignIn = (profile: AuthUser) => {
    setAuthError(null);
    const user = signInWithDemoAccount({
      displayName: profile.displayName,
      email: profile.email,
      presetUid: profile.uid,
      accountRole: profile.accountRole,
    });
    setCurrentUser(user);
    if (profile.accountRole) {
      void saveAccountRole(user, profile.accountRole);
      setAccountRole(profile.accountRole);
      setIsSelectingRole(false);
      showToast(`Signed in as ${user.displayName} (${profile.accountRole})`);
    } else {
      setAccountRole(null);
      setIsSelectingRole(true);
    }
  };

  const handleSelectAccountRole = async (role: AccountRole) => {
    if (!currentUser) return;
    await saveAccountRole(currentUser, role);
    setCurrentUser({ ...currentUser, accountRole: role });
    setAccountRole(role);
    setIsSelectingRole(false);
    setActiveRoomCode(null);
    setRoomState(null);
    setReport(null);
    setJoinRoomError(null);
    showToast(
      role === 'teacher'
        ? 'Teacher workspace active — connect Google Classroom or manage project rooms.'
        : 'Student workspace active — enter a Room Code from your teacher to join.',
    );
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
  };

  const handleLoadSampleRoom = async () => {
    const base = buildSampleRoomState('ROOM-101');
    const sample: RoomState = {
      ...base,
      teacherUid: currentUser?.uid ?? base.teacherUid,
      teacherName: currentUser?.displayName ?? base.teacherName,
      teacherEmail: currentUser?.email ?? base.teacherEmail,
    };
    const saved = await publishRoomState(sample);
    setActiveRoomCode(saved.roomCode);
    setRoomState(saved);
    setTeacherTab('report');
    setReport(null);
    syncRoomParamInUrl(saved.roomCode);
    showToast('Loaded sample project room ROOM-101 (Renewable Energy Model).');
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
    if (activeRoomCode) {
      void addManualStudentToRoom(activeRoomCode, newStudent).then((updated) => {
        if (updated) setRoomState(updated);
      });
    }
    setReport(null);
    return newStudent;
  };

  const handleUpdateStudentRole = (studentId: string, role: StudentRole) => {
    if (!activeRoomCode) return;
    void updateRoomStudentRole(activeRoomCode, studentId, role).then((updated) => {
      if (updated) setRoomState(updated);
    });
    setReport(null);
  };

  const handleRemoveStudent = (studentId: string) => {
    if (!activeRoomCode) return;
    void removeStudentFromRoom(activeRoomCode, studentId).then((updated) => {
      if (updated) setRoomState(updated);
    });
    setReport(null);
  };

  const handleAddCheckIn = (input: Omit<CheckIn, 'id' | 'timestamp'>) => {
    if (!activeRoomCode) return;
    const entry: CheckIn = {
      ...input,
      id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    void appendCheckInToRoom(activeRoomCode, entry).then((updated) => {
      if (updated) setRoomState(updated);
    });
    setReport(null);
  };

  const handleChangeDocUrl = (url: string) => {
    if (!activeRoomCode) return;
    void updateRoomSharedDoc(activeRoomCode, { sharedDocUrl: url }).then((updated) => {
      if (updated) setRoomState(updated);
    });
  };

  const handleUpdateSlideActivity = (summary: SlideActivitySummary | null) => {
    if (!activeRoomCode) return;
    void updateRoomSharedDoc(activeRoomCode, { slideActivity: summary }).then((updated) => {
      if (updated) setRoomState(updated);
    });
    setReport(null);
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
    if (!activeRoomCode) return;
    void updateRoomTeacherOverride(activeRoomCode, studentId, next).then((updated) => {
      if (updated) setRoomState(updated);
    });
  };

  const handleResetOverride = (studentId: string) => {
    if (!activeRoomCode) return;
    void updateRoomTeacherOverride(activeRoomCode, studentId, null).then((updated) => {
      if (updated) setRoomState(updated);
    });
  };

  const handleUpdateAccessSettings = (settings: {
    isLocked?: boolean;
    restrictToRoster?: boolean;
  }) => {
    if (!activeRoomCode) return;
    void updateRoomAccessSettings(activeRoomCode, settings).then((updated) => {
      if (updated) {
        setRoomState(updated);
        showToast(
          settings.isLocked !== undefined
            ? settings.isLocked
              ? `Room ${activeRoomCode} locked — new joins blocked.`
              : `Room ${activeRoomCode} unlocked for student joins.`
            : settings.restrictToRoster
              ? `Roster-Only Mode enabled for ${activeRoomCode}.`
              : `Any signed-in student can now join ${activeRoomCode}.`,
        );
      }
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

  // Seed ROOM-101 sample room lazily once for demo discoverability.
  useEffect(() => {
    ensureSampleRoomExists();
  }, []);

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

  // Screen 1: Dedicated Google Sign-In Login Gate
  if (!currentUser) {
    return (
      <>
        <LoginPage
          pendingRoomCode={pendingRoomCode}
          authError={authError}
          isSigningIn={isSigningIn}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onDemoSignIn={handleCustomDemoSignIn}
          onQuickPresetSignIn={handleQuickPresetSignIn}
          onOpenCloudSetup={() => setIsCloudModalOpen(true)}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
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
          onSelectRole={(role) => void handleSelectAccountRole(role)}
          onSignOut={() => void handleSignOut()}
        />
        {modals}
      </>
    );
  }

  // Screen 3 & 4: Authenticated Role-Scoped Workspace
  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      <Header
        currentUser={currentUser}
        accountRole={accountRole}
        activeRoomCode={activeRoomCode}
        projectName={roomState?.projectName}
        teacherTab={teacherTab}
        onChangeTeacherTab={setTeacherTab}
        ageMode={ageMode}
        onChangeAgeMode={setAgeMode}
        onExitRoom={handleExitRoom}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onOpenCloudSetupModal={() => setIsCloudModalOpen(true)}
        hasApiKey={hasApiKey}
        isLiveAuth={isLiveGoogleAuthAvailable()}
        syncMode={syncMode}
        onSwitchRole={() => setIsSelectingRole(true)}
        onSignOut={() => void handleSignOut()}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="no-print mb-5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900 shadow-xs"
          >
            {toastMessage}
          </div>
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

      {modals}
    </div>
  );
}

export default App;
