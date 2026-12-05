import { useEffect, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { CloudSetupModal } from './components/CloudSetupModal';
import { Header } from './components/Header';
import { SharedDocTracker } from './components/SharedDocTracker';
import { StudentCheckInView } from './components/StudentCheckInView';
import { TeacherReportView } from './components/TeacherReportView';
import {
  SAMPLE_PROJECT_NAME,
  SAMPLE_SLIDES_URL,
  createSampleCheckIns,
  createSampleSlideActivity,
  createSampleStudents,
} from './data/sampleClass';
import { generateGradingReport, getEffectiveApiKey } from './services/geminiService';
import {
  getGoogleOAuthToken,
  getSavedRoomCode,
  isFirebaseConfigured,
  normalizeRoomCode,
  publishRoomState,
  readLocalRoomState,
  saveRoomCode,
  setSimulatedUser,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuth,
  subscribeToRoom,
} from './services/roomSyncService';
import type {
  ActiveTab,
  AgeMode,
  AuthUser,
  CheckIn,
  GradingReport,
  RoomState,
  SlideActivitySummary,
  Student,
  StudentRole,
  TeacherOverride,
} from './types';
import { ROLE_STYLES } from './utils/roleStyles';

function createInitialRoomState(roomCode: string): RoomState {
  const existing = readLocalRoomState(roomCode);
  if (existing) return existing;
  const students = createSampleStudents();
  return {
    roomCode,
    projectName: SAMPLE_PROJECT_NAME,
    students,
    checkIns: createSampleCheckIns(),
    overrides: {},
    sharedDocUrl: SAMPLE_SLIDES_URL,
    slideActivity: createSampleSlideActivity(students),
    updatedAt: new Date().toISOString(),
  };
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('checkin');
  const [ageMode, setAgeMode] = useState<AgeMode>('secondary');
  const [roomCode, setRoomCode] = useState<string>(() => getSavedRoomCode());
  const [roomState, setRoomState] = useState<RoomState>(() =>
    createInitialRoomState(getSavedRoomCode()),
  );

  const [report, setReport] = useState<GradingReport | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(() => Boolean(getEffectiveApiKey()));
  const [firebaseVersion, setFirebaseVersion] = useState(0);
  const [syncMode, setSyncMode] = useState<'firestore' | 'local'>(() =>
    isFirebaseConfigured() ? 'firestore' : 'local',
  );

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [oauthToken, setOauthToken] = useState<string>(() => getGoogleOAuthToken());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3400);
  };

  useEffect(() => {
    setHasApiKey(Boolean(getEffectiveApiKey()));
  }, [isApiKeyModalOpen]);

  useEffect(() => {
    return subscribeToAuth((user) => {
      setCurrentUser(user);
    });
  }, [firebaseVersion]);

  useEffect(() => {
    return subscribeToRoom(
      roomCode,
      (incoming) => {
        setRoomState(incoming);
      },
      (mode) => setSyncMode(mode),
    );
  }, [roomCode, firebaseVersion]);

  const commitRoomUpdate = (updater: (prev: RoomState) => RoomState) => {
    setRoomState((prev) => {
      const next = updater(prev);
      void publishRoomState(next);
      return next;
    });
  };

  const handleChangeRoomCode = (rawCode: string) => {
    const nextCode = saveRoomCode(rawCode);
    setRoomCode(nextCode);
    setReport(null);
    const localExisting = readLocalRoomState(nextCode);
    if (localExisting) {
      setRoomState(localExisting);
      showToast(`Joined room ${nextCode}.`);
    } else {
      const students = createSampleStudents();
      const fresh: RoomState = {
        roomCode: normalizeRoomCode(nextCode),
        projectName: SAMPLE_PROJECT_NAME,
        students,
        checkIns: createSampleCheckIns(),
        overrides: {},
        sharedDocUrl: SAMPLE_SLIDES_URL,
        slideActivity: createSampleSlideActivity(students),
        updatedAt: new Date().toISOString(),
      };
      setRoomState(fresh);
      void publishRoomState(fresh);
      showToast(`Created and joined room ${nextCode}.`);
    }
  };

  const handleGoogleSignIn = async () => {
    const res = await signInWithGoogleAccount();
    if (res.error) {
      showToast(res.error);
      return;
    }
    if (res.oauthToken) {
      setOauthToken(res.oauthToken);
    }
    if (res.user) {
      setCurrentUser(res.user);
      showToast(`Signed in as ${res.user.displayName}`);
    }
  };

  const handleSelectSimulatedUser = (user: AuthUser) => {
    setSimulatedUser(user);
    setCurrentUser(user);
    showToast(`Switched simulated account to ${user.displayName}`);
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setOauthToken('');
    setCurrentUser(null);
    showToast('Signed out.');
  };

  const handleLoadSampleClass = () => {
    const students = createSampleStudents();
    const sampleState: RoomState = {
      roomCode,
      projectName: SAMPLE_PROJECT_NAME,
      students,
      checkIns: createSampleCheckIns(),
      overrides: {},
      sharedDocUrl: SAMPLE_SLIDES_URL,
      slideActivity: createSampleSlideActivity(students),
      updatedAt: new Date().toISOString(),
    };
    setRoomState(sampleState);
    void publishRoomState(sampleState);
    setReport(null);
    showToast(
      `Loaded "Renewable Energy Model" sample class (4 students, 9 check-ins, 6 slides) into ${roomCode}.`,
    );
  };

  const handleAddStudent = (name: string, role: StudentRole): Student => {
    const newStudent: Student = {
      id: `student-${Date.now()}`,
      name,
      role,
      avatarColor: ROLE_STYLES[role].avatarBg,
      email: `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}@school.edu`,
    };
    commitRoomUpdate((prev) => ({
      ...prev,
      students: [...prev.students, newStudent],
    }));
    setReport(null);
    return newStudent;
  };

  const handleAddCheckIn = (input: Omit<CheckIn, 'id' | 'timestamp'>) => {
    const entry: CheckIn = {
      ...input,
      id: `ci-${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    commitRoomUpdate((prev) => ({
      ...prev,
      checkIns: [...prev.checkIns, entry],
    }));
    setReport(null);
  };

  const handleChangeDocUrl = (url: string) => {
    commitRoomUpdate((prev) => ({
      ...prev,
      sharedDocUrl: url,
    }));
  };

  const handleUpdateSlideActivity = (summary: SlideActivitySummary | null) => {
    commitRoomUpdate((prev) => ({
      ...prev,
      slideActivity: summary,
    }));
    setReport(null);
    if (summary) {
      showToast(
        `Synced ${summary.totalRevisions} ${summary.docType} revisions across ${summary.contributors.length} contributors.`,
      );
    }
  };

  const handleGenerateReport = async () => {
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
    commitRoomUpdate((prev) => ({
      ...prev,
      overrides: {
        ...prev.overrides,
        [studentId]: next,
      },
    }));
  };

  const handleResetOverride = (studentId: string) => {
    commitRoomUpdate((prev) => {
      const copy = { ...prev.overrides };
      delete copy[studentId];
      return {
        ...prev,
        overrides: copy,
      };
    });
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        ageMode={ageMode}
        onChangeAgeMode={setAgeMode}
        onLoadSampleClass={handleLoadSampleClass}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onOpenCloudSetupModal={() => setIsCloudModalOpen(true)}
        hasApiKey={hasApiKey}
        isFirebaseActive={isFirebaseConfigured()}
        syncMode={syncMode}
        roomCode={roomCode}
        onChangeRoomCode={handleChangeRoomCode}
        currentUser={currentUser}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onSelectSimulatedUser={handleSelectSimulatedUser}
        onSignOut={() => void handleSignOut()}
        projectName={roomState.projectName}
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

        {activeTab === 'checkin' ? (
          <StudentCheckInView
            ageMode={ageMode}
            students={roomState.students}
            checkIns={roomState.checkIns}
            currentUser={currentUser}
            onAddStudent={handleAddStudent}
            onAddCheckIn={handleAddCheckIn}
          />
        ) : (
          <TeacherReportView
            roomCode={roomCode}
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
      </main>

      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onKeyChanged={() => setHasApiKey(Boolean(getEffectiveApiKey()))}
      />

      <CloudSetupModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onConfigChanged={() => {
          setFirebaseVersion((v) => v + 1);
          setSyncMode(isFirebaseConfigured() ? 'firestore' : 'local');
        }}
      />
    </div>
  );
}

export default App;
