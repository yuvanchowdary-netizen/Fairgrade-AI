import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

function setupBrowserGlobals(initialUrl = 'https://fairgrade-ai.vercel.app/') {
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  let currentHref = initialUrl;
  const listeners = new Map<string, Set<(e: unknown) => void>>();

  const mockWindow = {
    location: {
      get href() {
        return currentHref;
      },
      get hostname() {
        return new URL(currentHref).hostname;
      },
      get origin() {
        return new URL(currentHref).origin;
      },
      get search() {
        return new URL(currentHref).search;
      },
    },
    history: {
      replaceState(_data: unknown, _title: string, nextUrl: string) {
        currentHref = new URL(nextUrl, currentHref).toString();
      },
    },
    addEventListener(type: string, fn: (e: unknown) => void) {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event: { type: string }) {
      for (const fn of listeners.get(event.type) ?? []) {
        fn(event);
      }
      return true;
    },
  };

  Object.assign(globalThis, {
    window: mockWindow,
    localStorage: local,
    sessionStorage: session,
    CustomEvent: class CustomEventPolyfill {
      type: string;
      detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
  });

  return {
    getHref: () => currentHref,
    localStorage: local,
    sessionStorage: session,
  };
}

import {
  hydratePresenterModeFromUrl,
  isPresenterDeviceUnlocked,
  lockPresenterDevice,
  unlockPresenterDevice,
} from '../src/services/presenterModeService';
import {
  appendCheckInToRoom,
  buildSampleRoomState,
  createProjectRoom,
  deleteProjectRoom,
  ensureSampleRoomExists,
  findRoomByCode,
  generateRoomCode,
  getGoogleOAuthToken,
  getOAuthTokenRemainingMinutes,
  hasClassroomScopesGranted,
  isOAuthTokenExpired,
  joinRoomAsStudent,
  parseFirebaseConfig,
  saveGoogleClientId,
  saveGoogleOAuthToken,
  signInWithDemoAccount,
  updateRoomAccessSettings,
  updateRoomTeacherOverride,
} from '../src/services/roomSyncService';
import {
  CLASSROOM_SCOPES,
  fetchClassroomCourses,
  fetchClassroomSubmissions,
  getDemoClassroomBundle,
} from '../src/services/classroomService';
import {
  buildSimulatedSlideActivity,
  extractGoogleFileId,
  parsePastedSlideActivity,
} from '../src/services/driveTrackerService';
import {
  generateGradingReport,
  generateSmartNudge,
  runGenuineProofAudit,
} from '../src/services/geminiService';
import { handleGeminiRequest } from '../api/gemini';
import { sanitizeCsvCell, sanitizeHttpUrl } from '../src/utils/security';
import type { CheckIn } from '../src/types';

describe('1. Presenter Device Lock (presenterModeService)', () => {
  beforeEach(() => {
    setupBrowserGlobals('https://fairgrade-ai.vercel.app/');
  });

  it('TC01: stays locked by default on public production domain', () => {
    assert.equal(isPresenterDeviceUnlocked(), false);
  });

  it('TC02: auto-unlocks on localhost', () => {
    setupBrowserGlobals('http://localhost:5173/');
    assert.equal(isPresenterDeviceUnlocked(), true);
  });

  it('TC03: rejects wrong passcode and accepts case-insensitive valid passcode', () => {
    assert.equal(unlockPresenterDevice('WRONG-PASS'), false);
    assert.equal(isPresenterDeviceUnlocked(), false);

    assert.equal(unlockPresenterDevice('yuvan-demo-2026'), true);
    assert.equal(isPresenterDeviceUnlocked(), true);

    lockPresenterDevice();
    assert.equal(isPresenterDeviceUnlocked(), false);
  });

  it('TC04: ?presenter=<KEY> unlocks device and strips secret param while preserving ?room=', () => {
    const env = setupBrowserGlobals(
      'https://fairgrade-ai.vercel.app/?room=SOLA-7K&presenter=YUVAN-DEMO-2026',
    );
    const res = hydratePresenterModeFromUrl();
    assert.equal(res.unlocked, true);
    assert.equal(res.justChanged, 'unlocked');
    assert.equal(env.getHref(), 'https://fairgrade-ai.vercel.app/?room=SOLA-7K');
  });

  it('TC05: ?presenter=lock relocks device and strips query parameter', () => {
    unlockPresenterDevice('YUVAN-DEMO-2026');
    const env = setupBrowserGlobals('https://fairgrade-ai.vercel.app/?presenter=lock');
    const res = hydratePresenterModeFromUrl();
    assert.equal(res.unlocked, false);
    assert.equal(res.justChanged, 'locked');
    assert.equal(env.getHref(), 'https://fairgrade-ai.vercel.app/');
  });
});

describe('2. Firebase & Google OAuth Config Parsing (roomSyncService)', () => {
  beforeEach(() => {
    setupBrowserGlobals('https://fairgrade-ai.vercel.app/');
  });

  it('TC06: parses strict JSON Firebase config', () => {
    const parsed = parseFirebaseConfig(
      '{"apiKey":"AIzaSyTest123","authDomain":"fairgrade.firebaseapp.com","projectId":"fairgrade-ai"}',
    );
    assert.ok(parsed);
    assert.equal(parsed.projectId, 'fairgrade-ai');
  });

  it('TC07: parses raw JS snippet copied directly from Firebase Console', () => {
    const snippet = `
      // Web app's Firebase configuration
      const firebaseConfig = {
        apiKey: "AIzaSySnippet123",
        authDomain: "fairgrade-demo.firebaseapp.com",
        projectId: "fairgrade-demo",
        appId: "1:123456:web:abcdef",
      };
    `;
    const parsed = parseFirebaseConfig(snippet);
    assert.ok(parsed);
    assert.equal(parsed.apiKey, 'AIzaSySnippet123');
    assert.equal(parsed.projectId, 'fairgrade-demo');
  });

  it('TC08: rejects Firebase config missing required apiKey or projectId', () => {
    assert.equal(parseFirebaseConfig('{"apiKey":"AIzaOnly"}'), null);
    assert.equal(parseFirebaseConfig('not valid config'), null);
  });

  it('TC09: validates Google OAuth Client ID suffix', () => {
    assert.equal(saveGoogleClientId('bad-client-id').ok, false);
    assert.equal(saveGoogleClientId('12345-abc.apps.googleusercontent.com').ok, true);
  });
});

describe('3. Room Lifecycle, RBAC Locks & Concurrency (roomSyncService)', () => {
  beforeEach(() => {
    setupBrowserGlobals('https://fairgrade-ai.vercel.app/');
  });

  it('TC10: generateRoomCode omits ambiguous characters O, 0, I, 1', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateRoomCode('Solar Energy');
      assert.match(code, /^[A-Z]+-[A-HJ-NP-Z2-9]{3}$/);
    }
  });

  it('TC11: findRoomByCode returns null for nonexistent code and resolves ROOM-101', async () => {
    assert.equal(await findRoomByCode('DOES-NOT-EXIST'), null);
    const sample = await findRoomByCode('ROOM-101');
    assert.ok(sample);
    assert.equal(sample.roomCode, 'ROOM-101');
  });

  it('TC12: teacher creates room and student enrolls atomically with memberUids', async () => {
    const teacher = signInWithDemoAccount({
      displayName: 'Ms. Rivera',
      email: 'rivera@school.edu',
      accountRole: 'teacher',
    });
    const room = await createProjectRoom({
      projectName: 'Solar Car Build',
      roomCode: 'SOLA-7K',
      teacher,
    });
    assert.equal(room.teacherUid, teacher.uid);

    const student = signInWithDemoAccount({
      displayName: 'Aisha Rahman',
      email: 'aisha@school.edu',
      accountRole: 'student',
    });
    const joinRes = await joinRoomAsStudent({
      roomCode: 'SOLA-7K',
      user: student,
      role: 'Slide Designer',
    });
    assert.ok(joinRes.room);
    assert.equal(joinRes.room.students.length, 1);
    assert.equal(joinRes.room.students[0].role, 'Slide Designer');
    assert.ok(joinRes.room.memberUids?.includes(student.uid));
  });

  it('TC13: locked room blocks new students but permits already-enrolled teammates', async () => {
    const teacher = signInWithDemoAccount({
      displayName: 'Ms. Rivera',
      email: 'rivera@school.edu',
      accountRole: 'teacher',
    });
    await createProjectRoom({ projectName: 'Locked Lab', roomCode: 'LOCK-9X', teacher });

    const enrolledStudent = signInWithDemoAccount({
      displayName: 'Maya Lin',
      email: 'maya@school.edu',
      accountRole: 'student',
    });
    await joinRoomAsStudent({ roomCode: 'LOCK-9X', user: enrolledStudent, role: 'Researcher' });

    await updateRoomAccessSettings('LOCK-9X', { isLocked: true });

    const intruder = signInWithDemoAccount({
      displayName: 'Outsider',
      email: 'outsider@school.edu',
      accountRole: 'student',
    });
    const blocked = await joinRoomAsStudent({
      roomCode: 'LOCK-9X',
      user: intruder,
      role: 'Presenter',
    });
    assert.ok(blocked.error);
    assert.match(blocked.error, /locked/i);

    const allowedAgain = await joinRoomAsStudent({
      roomCode: 'LOCK-9X',
      user: enrolledStudent,
      role: 'Project Manager',
    });
    assert.ok(allowedAgain.room);
    assert.equal(allowedAgain.student?.role, 'Project Manager');
  });

  it('TC14: roster-only mode blocks unlisted students and admits pre-enrolled emails', async () => {
    const teacher = signInWithDemoAccount({
      displayName: 'Ms. Rivera',
      email: 'rivera@school.edu',
      accountRole: 'teacher',
    });
    await createProjectRoom({
      projectName: 'Classroom Roster Project',
      roomCode: 'ROST-2M',
      teacher,
      initialStudents: [
        {
          id: 'gc-liam',
          name: 'Liam Chen',
          email: 'liam@school.edu',
          role: 'Researcher',
          avatarColor: 'bg-emerald-600',
        },
      ],
    });
    await updateRoomAccessSettings('ROST-2M', { restrictToRoster: true });

    const stranger = signInWithDemoAccount({
      displayName: 'Guest',
      email: 'guest@school.edu',
      accountRole: 'student',
    });
    const denied = await joinRoomAsStudent({
      roomCode: 'ROST-2M',
      user: stranger,
      role: 'Fact Finder',
    });
    assert.ok(denied.error);
    assert.match(denied.error, /roster/i);

    const liam = signInWithDemoAccount({
      displayName: 'Liam Chen',
      email: 'liam@school.edu',
      accountRole: 'student',
    });
    const admitted = await joinRoomAsStudent({
      roomCode: 'ROST-2M',
      user: liam,
      role: 'Fact Finder',
    });
    assert.ok(admitted.room);
    assert.equal(admitted.room.students.length, 1);
  });

  it('TC15: appendCheckInToRoom preserves existing check-ins and deduplicates by id', async () => {
    const sample = ensureSampleRoomExists();
    const initialCount = sample.checkIns.length;
    const ci: CheckIn = {
      id: 'ci-unique-1',
      studentId: sample.students[0].id,
      studentName: sample.students[0].name,
      role: sample.students[0].role,
      summary: 'Completed wind turbine voltage graph and verified calculations.',
      proof: {},
      teamwork: { rating: 5, targetTeammate: 'Team Overall', feedback: 'Great teamwork' },
      timestamp: new Date().toISOString(),
      authorUid: 'google-123',
      authorVerified: true,
    };
    const afterFirst = await appendCheckInToRoom('ROOM-101', ci);
    assert.equal(afterFirst?.checkIns.length, initialCount + 1);

    const afterDuplicate = await appendCheckInToRoom('ROOM-101', ci);
    assert.equal(afterDuplicate?.checkIns.length, initialCount + 1);
  });

  it('TC16: teacher override update/reset and protected ROOM-101 deletion', async () => {
    ensureSampleRoomExists();
    const updated = await updateRoomTeacherOverride('ROOM-101', 'student-maya', {
      finalScore: 95,
      comment: 'Strong leadership',
    });
    assert.equal(updated?.overrides['student-maya']?.finalScore, 95);

    const cleared = await updateRoomTeacherOverride('ROOM-101', 'student-maya', null);
    assert.equal(cleared?.overrides['student-maya'], undefined);

    await deleteProjectRoom('ROOM-101');
    assert.ok(await findRoomByCode('ROOM-101'));

    const teacher = signInWithDemoAccount({
      displayName: 'Ms. Rivera',
      email: 'rivera@school.edu',
      accountRole: 'teacher',
    });
    await createProjectRoom({ projectName: 'Temp Room', roomCode: 'TEMP-5P', teacher });
    await deleteProjectRoom('TEMP-5P');
    assert.equal(await findRoomByCode('TEMP-5P'), null);
  });
});

describe('4. OAuth Token Expiry & Scope Tracking (roomSyncService)', () => {
  beforeEach(() => {
    setupBrowserGlobals('https://fairgrade-ai.vercel.app/');
  });

  it('TC17: tracks token lifetime and detects Classroom scope grant', () => {
    saveGoogleOAuthToken('tok-abc', 'openid email https://www.googleapis.com/auth/drive.readonly', 3600);
    assert.equal(getGoogleOAuthToken(), 'tok-abc');
    assert.equal(isOAuthTokenExpired(), false);
    assert.ok((getOAuthTokenRemainingMinutes() ?? 0) >= 50);
    assert.equal(hasClassroomScopesGranted(), false);

    saveGoogleOAuthToken('tok-abc', CLASSROOM_SCOPES.join(' '), 3600);
    assert.equal(hasClassroomScopesGranted(), true);
  });

  it('TC18: invalidates expired OAuth token cleanly', () => {
    saveGoogleOAuthToken('tok-old', CLASSROOM_SCOPES.join(' '), 3600);
    sessionStorage.setItem('fairgrade_google_oauth_expires_at', String(Date.now() - 5000));
    assert.equal(isOAuthTokenExpired(), true);
    assert.equal(getGoogleOAuthToken(), '');
    assert.equal(hasClassroomScopesGranted(), false);
  });
});

describe('5. Google Classroom Ingestion (classroomService)', () => {
  it('TC19: Demo Classroom bundle has courses, assignments, rosters, and Slides/Docs attachments', () => {
    const bundle = getDemoClassroomBundle();
    assert.ok(bundle.courses.length >= 2);
    const firstCourse = bundle.courses[0];
    const assignments = bundle.assignmentsByCourse[firstCourse.id];
    assert.ok(assignments.length >= 1);
    const submissions = bundle.submissionsByAssignment[assignments[0].id];
    assert.ok(submissions.length >= 4);
    assert.ok(submissions.some((s) => s.attachments.some((a) => a.docType === 'Google Slides')));
    assert.ok(submissions.some((s) => s.late));
  });

  it('TC20: fetchClassroomCourses handles missing token, 401 expiry, and 403 SERVICE_DISABLED', async () => {
    const noToken = await fetchClassroomCourses('');
    assert.ok(noToken.error);

    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () => new Response('Unauthorized', { status: 401 })) as typeof fetch;
      const res401 = await fetchClassroomCourses('expired-token');
      assert.match(res401.error ?? '', /expired/i);

      globalThis.fetch = (async () =>
        new Response('{"error":{"message":"SERVICE_DISABLED"}}', { status: 403 })) as typeof fetch;
      const res403 = await fetchClassroomCourses('valid-token');
      assert.match(res403.error ?? '', /disabled/i);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('TC21: fetchClassroomSubmissions maps Drive file attachments and roster names', async () => {
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            studentSubmissions: [
              {
                id: 'sub-1',
                userId: 'u-1',
                state: 'TURNED_IN',
                late: false,
                assignmentSubmission: {
                  attachments: [
                    {
                      driveFile: {
                        id: 'file-1',
                        title: 'Solar Deck',
                        alternateLink: 'https://docs.google.com/presentation/d/file-1/edit',
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )) as typeof fetch;

      const res = await fetchClassroomSubmissions({
        accessToken: 'live-token',
        courseId: 'c-1',
        courseWorkId: 'cw-1',
        roster: [{ userId: 'u-1', name: 'Maya Lin', email: 'maya@school.edu' }],
      });

      assert.equal(res.error, undefined);
      assert.equal(res.submissions?.length, 1);
      assert.equal(res.submissions?.[0].studentName, 'Maya Lin');
      assert.equal(res.submissions?.[0].attachments[0].docType, 'Google Slides');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('6. Google Slides / Docs Tracker (driveTrackerService)', () => {
  it('TC22: extractGoogleFileId parses Slides & Docs URLs and rejects invalid URLs', () => {
    const slides = extractGoogleFileId(
      'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit#slide=id.p',
    );
    assert.deepEqual(slides, {
      fileId: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
      docType: 'Google Slides',
    });

    const doc = extractGoogleFileId(
      'https://docs.google.com/document/d/1DocIdExample987654321/edit',
    );
    assert.deepEqual(doc, {
      fileId: '1DocIdExample987654321',
      docType: 'Google Doc',
    });

    assert.equal(extractGoogleFileId('https://example.com/not-google'), null);
  });

  it('TC23: buildSimulatedSlideActivity and parsePastedSlideActivity produce valid contributor totals', () => {
    const room = buildSampleRoomState('ROOM-101');
    const sim = buildSimulatedSlideActivity({ url: room.sharedDocUrl, students: room.students });
    const sumPct = sim.contributors.reduce((acc, c) => acc + c.editPercent, 0);
    assert.ok(sumPct >= 98 && sumPct <= 102);
    assert.ok((sim.slides?.length ?? 0) >= 4);

    const parsed = parsePastedSlideActivity({
      rawText: 'Maya Lin: 18 edits\nLiam Chen: 12 edits\nNoah Patel: 2 edits',
      url: room.sharedDocUrl,
      students: room.students,
    });
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.summary?.totalRevisions, 32);

    const invalid = parsePastedSlideActivity({
      rawText: 'no numbers here at all',
      url: room.sharedDocUrl,
      students: room.students,
    });
    assert.ok(invalid.error);
  });
});

describe('7. Gemini Service Simulated Fallbacks (geminiService)', () => {
  beforeEach(() => {
    setupBrowserGlobals('https://fairgrade-ai.vercel.app/');
  });

  it('TC24: generateSmartNudge returns targeted follow-up question in simulated mode', async () => {
    const nudge = await generateSmartNudge({
      studentName: 'Noah',
      role: 'Presenter',
      draftText: 'did slides',
    });
    assert.equal(nudge.source, 'simulated');
    assert.ok(nudge.question.length > 15);
  });

  it('TC25: runGenuineProofAudit returns structured verification result', async () => {
    const audit = await runGenuineProofAudit({
      studentName: 'Maya',
      role: 'Project Manager',
      summary: 'Built wind turbine blade assembly and tested output voltage.',
      proof: {
        fileName: 'turbine-prototype.png',
        fileMimeType: 'image/png',
        fileSize: 42000,
      },
    });
    assert.equal(typeof audit.verified, 'boolean');
    assert.ok(['High', 'Medium', 'Low'].includes(audit.confidence));
    assert.ok(audit.auditNote.length > 10);
  });

  it('TC26: generateGradingReport evaluates all students and flags low-effort / rush fairness alerts', async () => {
    const room = buildSampleRoomState('ROOM-101');
    const report = await generateGradingReport({
      projectName: room.projectName,
      students: room.students,
      checkIns: room.checkIns,
      slideActivity: room.slideActivity,
    });
    assert.equal(report.cards.length, room.students.length);
    assert.ok(report.projectSummary.length > 20);
    const chloeCard = report.cards.find((c) => c.studentName.toLowerCase().includes('chloe'));
    const mayaCard = report.cards.find((c) => c.studentName.toLowerCase().includes('maya'));
    assert.ok(chloeCard && mayaCard);
    assert.ok(mayaCard.suggestedScore > chloeCard.suggestedScore);
    assert.ok(chloeCard.fairnessAlert);
  });

  it('TC27: generateGradingReport handles brand-new empty room without crashing', async () => {
    const report = await generateGradingReport({
      projectName: 'Brand New Empty Room',
      students: [],
      checkIns: [],
      slideActivity: null,
    });
    assert.equal(report.cards.length, 0);
    assert.ok(report.projectSummary.length > 0);
  });
});

describe('8. Security & Injection Guards (security.ts)', () => {
  it('TC28: sanitizeHttpUrl blocks javascript:, data:, and vbscript: XSS links', () => {
    assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeHttpUrl('  JAVASCRIPT:fetch("https://evil.test")  '), null);
    assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeHttpUrl('vbscript:msgbox(1)'), null);
    assert.equal(sanitizeHttpUrl('not a url'), null);
  });

  it('TC29: sanitizeHttpUrl permits valid http/https links cleanly', () => {
    assert.equal(
      sanitizeHttpUrl('https://docs.google.com/presentation/d/abc123/edit'),
      'https://docs.google.com/presentation/d/abc123/edit',
    );
    assert.equal(sanitizeHttpUrl('http://localhost:5173/test'), 'http://localhost:5173/test');
  });

  it('TC30: sanitizeCsvCell neutralizes spreadsheet formula injection triggers', () => {
    assert.equal(
      sanitizeCsvCell('=HYPERLINK("https://evil.test","click")'),
      `"'=HYPERLINK(""https://evil.test"",""click"")"`,
    );
    assert.equal(sanitizeCsvCell('+cmd|/C calc!A0'), `'+cmd|/C calc!A0`);
    assert.equal(sanitizeCsvCell('-2+3'), `'-2+3`);
    assert.equal(sanitizeCsvCell('@SUM(A1:A10)'), `'@SUM(A1:A10)`);
    assert.equal(sanitizeCsvCell('Maya Lin'), 'Maya Lin');
    assert.equal(sanitizeCsvCell(94), '94');
  });

  it('TC31: /api/gemini enforces GET health, 405 method guard, 400 validation, and 503 missing key', async () => {
    const origKey = process.env.GEMINI_API_KEY;
    try {
      delete process.env.GEMINI_API_KEY;
      const getRes = await handleGeminiRequest(new Request('https://fairgrade-ai.vercel.app/api/gemini'));
      assert.equal(getRes.status, 200);
      const getJson = (await getRes.json()) as { ok: boolean; serverKeyConfigured: boolean };
      assert.equal(getJson.ok, true);
      assert.equal(getJson.serverKeyConfigured, false);

      const putRes = await handleGeminiRequest(
        new Request('https://fairgrade-ai.vercel.app/api/gemini', { method: 'PUT' }),
      );
      assert.equal(putRes.status, 405);

      const noKeyPost = await handleGeminiRequest(
        new Request('https://fairgrade-ai.vercel.app/api/gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: 'hello' }),
        }),
      );
      assert.equal(noKeyPost.status, 503);

      process.env.GEMINI_API_KEY = 'test-server-only-key';
      const badBodyRes = await handleGeminiRequest(
        new Request('https://fairgrade-ai.vercel.app/api/gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: '' }),
        }),
      );
      assert.equal(badBodyRes.status, 400);
    } finally {
      if (origKey !== undefined) {
        process.env.GEMINI_API_KEY = origKey;
      } else {
        delete process.env.GEMINI_API_KEY;
      }
    }
  });
});
