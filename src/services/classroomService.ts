import type {
  ClassroomAssignment,
  ClassroomCourse,
  ClassroomDriveAttachment,
  ClassroomStudentProfile,
  ClassroomSubmission,
  ClassroomSubmissionState,
} from '../types';

export const CLASSROOM_SCOPES = [
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
] as const;

interface RawClassroomCourse {
  id?: string;
  name?: string;
  section?: string;
  room?: string;
  alternateLink?: string;
  courseState?: string;
}

interface RawClassroomCourseWork {
  id?: string;
  courseId?: string;
  title?: string;
  description?: string;
  maxPoints?: number;
  alternateLink?: string;
  dueDate?: { year?: number; month?: number; day?: number };
}

interface RawClassroomStudent {
  userId?: string;
  profile?: {
    name?: { fullName?: string };
    emailAddress?: string;
  };
}

interface RawClassroomAttachment {
  driveFile?: {
    id?: string;
    title?: string;
    alternateLink?: string;
  };
  link?: {
    url?: string;
    title?: string;
  };
}

interface RawClassroomSubmission {
  id?: string;
  userId?: string;
  state?: string;
  late?: boolean;
  assignedGrade?: number;
  draftGrade?: number;
  updateTime?: string;
  assignmentSubmission?: {
    attachments?: RawClassroomAttachment[];
  };
}

function classifyDocType(url: string, title: string): ClassroomDriveAttachment['docType'] {
  const lowerUrl = url.toLowerCase();
  const lowerTitle = title.toLowerCase();
  if (lowerUrl.includes('/presentation/') || lowerTitle.includes('slide') || lowerTitle.includes('deck')) {
    return 'Google Slides';
  }
  if (lowerUrl.includes('/document/') || lowerTitle.includes('doc') || lowerTitle.includes('report')) {
    return 'Google Doc';
  }
  return 'Drive File';
}

function normalizeSubmissionState(raw?: string): ClassroomSubmissionState {
  switch (raw) {
    case 'TURNED_IN':
    case 'RETURNED':
    case 'RECLAIMED_BY_STUDENT':
    case 'CREATED':
      return raw;
    default:
      return 'NEW';
  }
}

function formatDueDate(dueDate?: { year?: number; month?: number; day?: number }): string | undefined {
  if (!dueDate?.year || !dueDate.month || !dueDate.day) return undefined;
  const dt = new Date(dueDate.year, dueDate.month - 1, dueDate.day);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function buildApiErrorMessage(status: number, rawBody: string): string {
  if (status === 401) {
    return 'Google session token expired or missing Classroom permission. Click "Reconnect Google Classroom" to authorize.';
  }
  if (status === 403) {
    if (rawBody.includes('SERVICE_DISABLED') || rawBody.includes('not been used')) {
      return 'Google Classroom API is disabled in your Google Cloud project. Enable "Google Classroom API" in Google Cloud Console, then retry.';
    }
    return 'Insufficient Google Classroom scopes or teacher permissions. Ensure you granted Classroom read access and teach at least one course.';
  }
  return `Google Classroom API error (${status}): ${rawBody.slice(0, 160)}`;
}

export async function fetchClassroomCourses(
  accessToken: string,
): Promise<{ courses?: ClassroomCourse[]; error?: string }> {
  if (!accessToken) {
    return {
      error: 'Connect your Google account with Classroom permissions to load live courses.',
    };
  }

  try {
    const res = await fetch(
      'https://classroom.googleapis.com/v1/courses?teacherId=me&courseStates=ACTIVE&pageSize=30',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );

    if (!res.ok) {
      const text = await res.text();
      return { error: buildApiErrorMessage(res.status, text) };
    }

    const json = (await res.json()) as { courses?: RawClassroomCourse[] };
    const courses: ClassroomCourse[] = (json.courses ?? [])
      .filter((c): c is RawClassroomCourse & { id: string; name: string } =>
        Boolean(c.id && c.name),
      )
      .map((c) => ({
        id: c.id,
        name: c.name,
        section: c.section,
        room: c.room,
        alternateLink: c.alternateLink,
        courseState: c.courseState,
      }));

    return { courses };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Network error calling Google Classroom API.',
    };
  }
}

export async function fetchClassroomCourseWork(
  accessToken: string,
  courseId: string,
): Promise<{ assignments?: ClassroomAssignment[]; error?: string }> {
  if (!accessToken) {
    return { error: 'Missing Google Classroom access token.' };
  }

  try {
    const res = await fetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(
        courseId,
      )}/courseWork?courseWorkStates=PUBLISHED&pageSize=30`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );

    if (!res.ok) {
      const text = await res.text();
      return { error: buildApiErrorMessage(res.status, text) };
    }

    const json = (await res.json()) as { courseWork?: RawClassroomCourseWork[] };
    const assignments: ClassroomAssignment[] = (json.courseWork ?? [])
      .filter((w): w is RawClassroomCourseWork & { id: string; title: string } =>
        Boolean(w.id && w.title),
      )
      .map((w) => ({
        id: w.id,
        courseId: w.courseId ?? courseId,
        title: w.title,
        description: w.description,
        maxPoints: w.maxPoints,
        dueDateLabel: formatDueDate(w.dueDate),
        alternateLink: w.alternateLink,
      }));

    return { assignments };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Failed to load course assignments.',
    };
  }
}

export async function fetchClassroomRoster(
  accessToken: string,
  courseId: string,
): Promise<{ students?: ClassroomStudentProfile[]; error?: string }> {
  if (!accessToken) {
    return { error: 'Missing Google Classroom access token.' };
  }

  try {
    const res = await fetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(
        courseId,
      )}/students?pageSize=100`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );

    if (!res.ok) {
      const text = await res.text();
      return { error: buildApiErrorMessage(res.status, text) };
    }

    const json = (await res.json()) as { students?: RawClassroomStudent[] };
    const students: ClassroomStudentProfile[] = (json.students ?? [])
      .filter((s): s is RawClassroomStudent & { userId: string } => Boolean(s.userId))
      .map((s) => ({
        userId: s.userId,
        name: s.profile?.name?.fullName?.trim() || 'Classroom Student',
        email: s.profile?.emailAddress,
      }));

    return { students };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Failed to fetch Classroom roster.',
    };
  }
}

export async function fetchClassroomSubmissions(params: {
  accessToken: string;
  courseId: string;
  courseWorkId: string;
  roster: ClassroomStudentProfile[];
}): Promise<{ submissions?: ClassroomSubmission[]; error?: string }> {
  if (!params.accessToken) {
    return { error: 'Missing Google Classroom access token.' };
  }

  try {
    const res = await fetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(
        params.courseId,
      )}/courseWork/${encodeURIComponent(params.courseWorkId)}/studentSubmissions?pageSize=100`,
      {
        headers: { Authorization: `Bearer ${params.accessToken}` },
      },
    );

    if (!res.ok) {
      const text = await res.text();
      return { error: buildApiErrorMessage(res.status, text) };
    }

    const rosterById = new Map(params.roster.map((student) => [student.userId, student]));
    const json = (await res.json()) as { studentSubmissions?: RawClassroomSubmission[] };

    const submissions: ClassroomSubmission[] = (json.studentSubmissions ?? [])
      .filter((s): s is RawClassroomSubmission & { id: string; userId: string } =>
        Boolean(s.id && s.userId),
      )
      .map((s) => {
        const profile = rosterById.get(s.userId);
        const rawAttachments = s.assignmentSubmission?.attachments ?? [];
        const attachments: ClassroomDriveAttachment[] = [];

        for (const att of rawAttachments) {
          if (att.driveFile?.alternateLink && att.driveFile.id) {
            const title = att.driveFile.title ?? 'Google Drive Attachment';
            attachments.push({
              id: att.driveFile.id,
              title,
              alternateLink: att.driveFile.alternateLink,
              docType: classifyDocType(att.driveFile.alternateLink, title),
            });
          } else if (att.link?.url) {
            const title = att.link.title ?? att.link.url;
            attachments.push({
              id: `link-${att.link.url.slice(-10)}`,
              title,
              alternateLink: att.link.url,
              docType: classifyDocType(att.link.url, title),
            });
          }
        }

        return {
          id: s.id,
          userId: s.userId,
          studentName: profile?.name ?? `Student ${s.userId.slice(-4)}`,
          studentEmail: profile?.email,
          state: normalizeSubmissionState(s.state),
          late: Boolean(s.late),
          assignedGrade: s.assignedGrade,
          draftGrade: s.draftGrade,
          updateTime: s.updateTime,
          attachments,
        };
      });

    return { submissions };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Failed to load student submissions.',
    };
  }
}

export interface DemoClassroomBundle {
  courses: ClassroomCourse[];
  assignmentsByCourse: Record<string, ClassroomAssignment[]>;
  rosterByCourse: Record<string, ClassroomStudentProfile[]>;
  submissionsByAssignment: Record<string, ClassroomSubmission[]>;
}

export function getDemoClassroomBundle(): DemoClassroomBundle {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const courses: ClassroomCourse[] = [
    {
      id: 'demo-course-sci',
      name: 'Sec 2E Integrated Science',
      section: 'Term 4 - Energy & Sustainability',
      room: 'Lab 3B',
      courseState: 'ACTIVE',
      alternateLink: 'https://classroom.google.com',
    },
    {
      id: 'demo-course-geo',
      name: 'Sec 2E Geography Inquiry',
      section: 'Urban Green Spaces Project',
      room: 'Room 204',
      courseState: 'ACTIVE',
      alternateLink: 'https://classroom.google.com',
    },
  ];

  const assignmentsByCourse: Record<string, ClassroomAssignment[]> = {
    'demo-course-sci': [
      {
        id: 'demo-cw-energy',
        courseId: 'demo-course-sci',
        title: 'Renewable Energy Model — Group Pitch Deck',
        description:
          'Collaborate on a 6-slide presentation documenting your turbine prototype, efficiency test data, and cost breakdown.',
        maxPoints: 100,
        dueDateLabel: 'Dec 12, 2026',
      },
      {
        id: 'demo-cw-water',
        courseId: 'demo-course-sci',
        title: 'Greywater Filtration Prototype Lab Report',
        description: 'Submit your group lab findings and filtration test measurements.',
        maxPoints: 50,
        dueDateLabel: 'Dec 18, 2026',
      },
    ],
    'demo-course-geo': [
      {
        id: 'demo-cw-park',
        courseId: 'demo-course-geo',
        title: 'Neighbourhood Microclimate Fieldwork Deck',
        description: 'Compare shaded vs open concrete temperatures across 4 campus zones.',
        maxPoints: 100,
        dueDateLabel: 'Dec 15, 2026',
      },
    ],
  };

  const sciRoster: ClassroomStudentProfile[] = [
    { userId: 'gc-maya', name: 'Maya Lin', email: 'maya@school.edu' },
    { userId: 'gc-liam', name: 'Liam Chen', email: 'liam@school.edu' },
    { userId: 'gc-chloe', name: 'Chloe Park', email: 'chloe@school.edu' },
    { userId: 'gc-noah', name: 'Noah Patel', email: 'noah@school.edu' },
  ];

  const geoRoster: ClassroomStudentProfile[] = [
    { userId: 'gc-aisha', name: 'Aisha Rahman', email: 'aisha@school.edu' },
    { userId: 'gc-ethan', name: 'Ethan Tan', email: 'ethan@school.edu' },
    { userId: 'gc-priya', name: 'Priya Nair', email: 'priya@school.edu' },
    { userId: 'gc-lucas', name: 'Lucas Lim', email: 'lucas@school.edu' },
  ];

  const rosterByCourse: Record<string, ClassroomStudentProfile[]> = {
    'demo-course-sci': sciRoster,
    'demo-course-geo': geoRoster,
  };

  const sharedEnergySlides: ClassroomDriveAttachment = {
    id: '1RenewableEnergyDeckFairGradeDemo2026',
    title: 'Team A — Renewable Energy Model Slides',
    alternateLink: 'https://docs.google.com/presentation/d/1RenewableEnergyDeckFairGradeDemo2026/edit',
    docType: 'Google Slides',
  };

  const waterDoc: ClassroomDriveAttachment = {
    id: '1GreywaterLabReportFairGradeDemo2026',
    title: 'Group 2 — Greywater Filtration Lab Doc',
    alternateLink: 'https://docs.google.com/document/d/1GreywaterLabReportFairGradeDemo2026/edit',
    docType: 'Google Doc',
  };

  const geoSlides: ClassroomDriveAttachment = {
    id: '1MicroclimateFieldworkDeckFairGrade2026',
    title: 'Sec 2E Microclimate Fieldwork Presentation',
    alternateLink: 'https://docs.google.com/presentation/d/1MicroclimateFieldworkDeckFairGrade2026/edit',
    docType: 'Google Slides',
  };

  const submissionsByAssignment: Record<string, ClassroomSubmission[]> = {
    'demo-cw-energy': [
      {
        id: 'sub-maya',
        userId: 'gc-maya',
        studentName: 'Maya Lin',
        studentEmail: 'maya@school.edu',
        state: 'TURNED_IN',
        late: false,
        updateTime: hoursAgo(4),
        attachments: [sharedEnergySlides],
      },
      {
        id: 'sub-liam',
        userId: 'gc-liam',
        studentName: 'Liam Chen',
        studentEmail: 'liam@school.edu',
        state: 'TURNED_IN',
        late: false,
        updateTime: hoursAgo(6),
        attachments: [sharedEnergySlides],
      },
      {
        id: 'sub-chloe',
        userId: 'gc-chloe',
        studentName: 'Chloe Park',
        studentEmail: 'chloe@school.edu',
        state: 'TURNED_IN',
        late: false,
        updateTime: hoursAgo(3),
        attachments: [sharedEnergySlides],
      },
      {
        id: 'sub-noah',
        userId: 'gc-noah',
        studentName: 'Noah Patel',
        studentEmail: 'noah@school.edu',
        state: 'CREATED',
        late: true,
        updateTime: hoursAgo(1),
        attachments: [],
      },
    ],
    'demo-cw-water': [
      {
        id: 'sub-w-maya',
        userId: 'gc-maya',
        studentName: 'Maya Lin',
        studentEmail: 'maya@school.edu',
        state: 'TURNED_IN',
        late: false,
        updateTime: hoursAgo(12),
        attachments: [waterDoc],
      },
      {
        id: 'sub-w-liam',
        userId: 'gc-liam',
        studentName: 'Liam Chen',
        studentEmail: 'liam@school.edu',
        state: 'CREATED',
        late: false,
        updateTime: hoursAgo(15),
        attachments: [waterDoc],
      },
    ],
    'demo-cw-park': [
      {
        id: 'sub-g-aisha',
        userId: 'gc-aisha',
        studentName: 'Aisha Rahman',
        studentEmail: 'aisha@school.edu',
        state: 'TURNED_IN',
        late: false,
        updateTime: hoursAgo(5),
        attachments: [geoSlides],
      },
      {
        id: 'sub-g-ethan',
        userId: 'gc-ethan',
        studentName: 'Ethan Tan',
        studentEmail: 'ethan@school.edu',
        state: 'TURNED_IN',
        late: false,
        updateTime: hoursAgo(8),
        attachments: [geoSlides],
      },
      {
        id: 'sub-g-priya',
        userId: 'gc-priya',
        studentName: 'Priya Nair',
        studentEmail: 'priya@school.edu',
        state: 'TURNED_IN',
        late: false,
        updateTime: hoursAgo(4),
        attachments: [geoSlides],
      },
      {
        id: 'sub-g-lucas',
        userId: 'gc-lucas',
        studentName: 'Lucas Lim',
        studentEmail: 'lucas@school.edu',
        state: 'CREATED',
        late: true,
        updateTime: hoursAgo(2),
        attachments: [],
      },
    ],
  };

  return {
    courses,
    assignmentsByCourse,
    rosterByCourse,
    submissionsByAssignment,
  };
}
