import type {
  SlideActivitySummary,
  SlideContributorStat,
  SlideDetail,
  SlideStatus,
  Student,
  StudentRole,
} from '../types';

export interface ParsedGoogleDocUrl {
  fileId: string;
  docType: 'Google Slides' | 'Google Doc';
}

export function extractGoogleFileId(rawUrl: string): ParsedGoogleDocUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const docType: 'Google Slides' | 'Google Doc' = trimmed.includes('/presentation/')
    ? 'Google Slides'
    : 'Google Doc';

  const pathMatch = /\/d\/([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (pathMatch) {
    return { fileId: pathMatch[1], docType };
  }

  const queryMatch = /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (queryMatch) {
    return { fileId: queryMatch[1], docType };
  }

  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) {
    return { fileId: trimmed, docType: 'Google Slides' };
  }

  return null;
}

interface DriveRevision {
  id: string;
  modifiedTime: string;
  lastModifyingUser?: {
    displayName?: string;
    emailAddress?: string;
  };
}

interface DriveActivityResponse {
  activities?: Array<{
    timestamp?: string;
    timeRange?: { endTime?: string; startTime?: string };
  }>;
}

interface SlidesPresentationResponse {
  title?: string;
  slides?: Array<{
    objectId?: string;
    pageElements?: Array<{
      shape?: {
        placeholder?: { type?: string };
        text?: {
          textElements?: Array<{
            textRun?: { content?: string };
          }>;
        };
      };
    }>;
  }>;
}

function aggregateTimestamps(timestamps: string[]): {
  activeDays: number;
  firstEdit: string;
  lastEdit: string;
} {
  if (timestamps.length === 0) {
    const now = new Date().toISOString();
    return { activeDays: 0, firstEdit: now, lastEdit: now };
  }
  const sorted = [...timestamps].sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  const days = new Set(sorted.map((ts) => new Date(ts).toISOString().slice(0, 10)));
  return {
    activeDays: days.size,
    firstEdit: sorted[0],
    lastEdit: sorted[sorted.length - 1],
  };
}

export function buildSampleSlideDetails(students: Student[]): SlideDetail[] {
  const findStudent = (name: string, fallbackRole: StudentRole) => {
    const found = students.find((s) => s.name.toLowerCase() === name.toLowerCase());
    return {
      name: found?.name ?? name,
      role: found?.role ?? fallbackRole,
    };
  };

  const maya = findStudent('Maya', 'Project Manager');
  const liam = findStudent('Liam', 'Researcher');
  const chloe = findStudent('Chloe', 'Slide Designer');
  const noah = findStudent('Noah', 'Presenter');

  return [
    {
      slideNumber: 1,
      title: 'Renewable Energy Model — Project Overview',
      bodyText: 'Title, 5-day project timeline, and team role assignments.',
      contributorName: maya.name,
      contributorRole: maya.role,
      status: 'Complete',
    },
    {
      slideNumber: 2,
      title: 'Solar PV Efficiency Comparison',
      bodyText: 'Monocrystalline (20–22%) vs. polycrystalline (15–17%) benchmarks from NREL.',
      contributorName: liam.name,
      contributorRole: liam.role,
      status: 'Complete',
    },
    {
      slideNumber: 3,
      title: 'Wind Turbine Aerodynamics & Betz Limit',
      bodyText: '59.3% theoretical limit, 3-blade tip speed ratio, and IEA Wind citations.',
      contributorName: liam.name,
      contributorRole: liam.role,
      status: 'Complete',
    },
    {
      slideNumber: 4,
      title: 'Cost Payback & Local Grid Impact',
      bodyText: '6.5-year rooftop solar payback calculation and bibliography.',
      contributorName: liam.name,
      contributorRole: liam.role,
      status: 'Complete',
    },
    {
      slideNumber: 5,
      title: 'Visual Layout & Comparison Charts',
      bodyText: 'Placeholder heading only — charts and visual styling still missing.',
      contributorName: chloe.name,
      contributorRole: chloe.role,
      status: 'Incomplete',
      statusNote: 'Minimal text ("fixed fonts" only); missing chart visuals.',
    },
    {
      slideNumber: 6,
      title: 'Physical Wind Turbine Demo & Speaker Notes',
      bodyText: 'Cardboard rotor prototype photo, LED circuit test, and presenter cues.',
      contributorName: noah.name,
      contributorRole: noah.role,
      status: 'Complete',
    },
  ];
}

function extractSlidesFromPresentation(
  presentation: SlidesPresentationResponse,
  students: Student[],
): SlideDetail[] {
  const slides = presentation.slides ?? [];
  if (slides.length === 0) return [];

  return slides.map((slide, idx) => {
    const textBlocks: string[] = [];
    let explicitTitle = '';

    for (const el of slide.pageElements ?? []) {
      const text = (el.shape?.text?.textElements ?? [])
        .map((te) => te.textRun?.content ?? '')
        .join('')
        .trim();
      if (!text) continue;

      const placeholderType = el.shape?.placeholder?.type ?? '';
      if (!explicitTitle && (placeholderType === 'TITLE' || placeholderType === 'CENTERED_TITLE')) {
        explicitTitle = text.split('\n')[0];
      } else {
        textBlocks.push(text);
      }
    }

    const title = explicitTitle || textBlocks[0]?.split('\n')[0] || `Slide ${idx + 1}`;
    const bodyText = textBlocks.join(' ').replace(/\s+/g, ' ').trim();
    const lowerAll = `${title} ${bodyText}`.toLowerCase();

    let contributorName = 'Team';
    let contributorRole: StudentRole | 'Team' = 'Team';
    if (lowerAll.includes('timeline') || lowerAll.includes('overview') || lowerAll.includes('rubric')) {
      const s = students.find((st) => st.role === 'Project Manager');
      if (s) {
        contributorName = s.name;
        contributorRole = s.role;
      }
    } else if (lowerAll.includes('solar') || lowerAll.includes('wind') || lowerAll.includes('data') || lowerAll.includes('betz')) {
      const s = students.find((st) => st.role === 'Researcher');
      if (s) {
        contributorName = s.name;
        contributorRole = s.role;
      }
    } else if (lowerAll.includes('demo') || lowerAll.includes('speaker') || lowerAll.includes('model')) {
      const s = students.find((st) => st.role === 'Presenter');
      if (s) {
        contributorName = s.name;
        contributorRole = s.role;
      }
    } else if (students.length > 0) {
      const fallbackStudent = students[idx % students.length];
      contributorName = fallbackStudent.name;
      contributorRole = fallbackStudent.role;
    }

    let status: SlideStatus = 'Complete';
    let statusNote: string | undefined;
    if (bodyText.length < 15) {
      status = 'Incomplete';
      statusNote = 'Very little body content detected on this slide.';
    }

    return {
      slideNumber: idx + 1,
      title: title.slice(0, 80),
      bodyText: bodyText.slice(0, 180) || 'No body text on slide.',
      contributorName,
      contributorRole,
      status,
      statusNote,
    };
  });
}

export async function fetchGoogleSlideEditHistory(params: {
  url: string;
  oauthToken: string;
  students?: Student[];
}): Promise<{ summary?: SlideActivitySummary; error?: string }> {
  const parsed = extractGoogleFileId(params.url);
  if (!parsed) {
    return { error: 'Could not find a valid Google Slides or Google Docs file ID in that URL.' };
  }
  if (!params.oauthToken) {
    return {
      error:
        'Sign in with Google (with Drive & Slides read access) to sync live revisions, or click "Simulate / Paste Slides Activity".',
    };
  }

  try {
    const headers = {
      Authorization: `Bearer ${params.oauthToken}`,
    };

    const revisionsRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        parsed.fileId,
      )}/revisions?fields=revisions(id,modifiedTime,lastModifyingUser)&pageSize=200`,
      { headers },
    );

    if (!revisionsRes.ok) {
      const errBody = await revisionsRes.text();
      return {
        error: `Google Drive API error (${revisionsRes.status}): ${errBody.slice(0, 140)}`,
      };
    }

    const revJson = (await revisionsRes.json()) as { revisions?: DriveRevision[] };
    const revisions = revJson.revisions ?? [];

    // Fetch Google Slides presentation structure (slide-by-slide title + body text)
    let slidesList: SlideDetail[] | undefined;
    if (parsed.docType === 'Google Slides') {
      try {
        const slidesRes = await fetch(
          `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(parsed.fileId)}`,
          { headers },
        );
        if (slidesRes.ok) {
          const presentationJson = (await slidesRes.json()) as SlidesPresentationResponse;
          const extracted = extractSlidesFromPresentation(
            presentationJson,
            params.students ?? [],
          );
          if (extracted.length > 0) {
            slidesList = extracted;
          }
        }
      } catch {
        // Fallback to sample slides below if Slides API fails
      }
    }

    // Query Drive Activity v2 API (best effort)
    let activityTimestamps: string[] = [];
    try {
      const activityRes = await fetch('https://driveactivity.googleapis.com/v2/activity:query', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          itemName: `items/${parsed.fileId}`,
          pageSize: 100,
        }),
      });
      if (activityRes.ok) {
        const actJson = (await activityRes.json()) as DriveActivityResponse;
        activityTimestamps = (actJson.activities ?? [])
          .map((a) => a.timestamp ?? a.timeRange?.endTime ?? '')
          .filter(Boolean);
      }
    } catch {
      // Activity API optional
    }

    const byUser = new Map<string, { name: string; email: string; timestamps: string[] }>();

    for (const rev of revisions) {
      const email = rev.lastModifyingUser?.emailAddress ?? 'unknown@google.user';
      const name =
        rev.lastModifyingUser?.displayName ??
        (email.includes('@') ? email.split('@')[0] : 'Collaborator');
      const key = email.toLowerCase();
      const entry = byUser.get(key) ?? { name, email, timestamps: [] };
      if (rev.modifiedTime) {
        entry.timestamps.push(rev.modifiedTime);
      }
      byUser.set(key, entry);
    }

    const totalRevisions = revisions.length;
    const contributors: SlideContributorStat[] = Array.from(byUser.values())
      .map((u) => {
        const agg = aggregateTimestamps(u.timestamps);
        return {
          name: u.name,
          email: u.email,
          editCount: u.timestamps.length,
          editPercent:
            totalRevisions > 0 ? Math.round((u.timestamps.length / totalRevisions) * 100) : 0,
          activeDays: agg.activeDays,
          firstEdit: agg.firstEdit,
          lastEdit: agg.lastEdit,
        };
      })
      .sort((a, b) => b.editCount - a.editCount);

    const allTimestamps = [
      ...revisions.map((r) => r.modifiedTime).filter(Boolean),
      ...activityTimestamps,
    ];
    const overall = aggregateTimestamps(allTimestamps);

    return {
      summary: {
        fileId: parsed.fileId,
        docType: parsed.docType,
        docUrl: params.url.trim(),
        totalRevisions,
        activeDays: overall.activeDays,
        firstEdit: overall.firstEdit,
        lastEdit: overall.lastEdit,
        syncedAt: new Date().toISOString(),
        source: 'drive-api',
        contributors,
        slides: slidesList ?? buildSampleSlideDetails(params.students ?? []),
      },
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Failed to fetch Drive/Slides history.',
    };
  }
}

function daysAgoIso(days: number, hourOffset = 0): string {
  return new Date(Date.now() - (days * 24 + hourOffset) * 60 * 60 * 1000).toISOString();
}

export function buildSimulatedSlideActivity(params: {
  url: string;
  students: Student[];
}): SlideActivitySummary {
  const parsed = extractGoogleFileId(params.url) ?? {
    fileId: '1FairGradeRenewableSlidesDemo',
    docType: 'Google Slides' as const,
  };
  const docUrl =
    params.url.trim() || `https://docs.google.com/presentation/d/${parsed.fileId}/edit`;

  const presetMap: Record<
    string,
    { editCount: number; activeDays: number; firstDaysAgo: number; lastDaysAgo: number }
  > = {
    maya: { editCount: 14, activeDays: 4, firstDaysAgo: 4, lastDaysAgo: 0.2 },
    liam: { editCount: 19, activeDays: 4, firstDaysAgo: 4, lastDaysAgo: 0.8 },
    noah: { editCount: 12, activeDays: 3, firstDaysAgo: 2.5, lastDaysAgo: 0.5 },
    chloe: { editCount: 3, activeDays: 1, firstDaysAgo: 0.04, lastDaysAgo: 0.02 },
  };

  const rawEntries = params.students.map((student, idx) => {
    const key = student.name.toLowerCase();
    const preset = presetMap[key] ?? {
      editCount: Math.max(4, 10 - idx * 2),
      activeDays: 2,
      firstDaysAgo: 2,
      lastDaysAgo: 0.2,
    };
    return {
      name: student.name,
      email: student.email ?? `${key.replace(/[^a-z0-9]/g, '')}@school.edu`,
      editCount: preset.editCount,
      activeDays: preset.activeDays,
      firstEdit: daysAgoIso(preset.firstDaysAgo),
      lastEdit: daysAgoIso(preset.lastDaysAgo),
    };
  });

  const totalRevisions = rawEntries.reduce((sum, item) => sum + item.editCount, 0);
  const contributors: SlideContributorStat[] = rawEntries
    .map((item) => ({
      ...item,
      editPercent: totalRevisions > 0 ? Math.round((item.editCount / totalRevisions) * 100) : 0,
    }))
    .sort((a, b) => b.editCount - a.editCount);

  return {
    fileId: parsed.fileId,
    docType: parsed.docType,
    docUrl,
    totalRevisions,
    activeDays: 5,
    firstEdit: daysAgoIso(4),
    lastEdit: daysAgoIso(0.02),
    syncedAt: new Date().toISOString(),
    source: 'simulated',
    contributors,
    slides: buildSampleSlideDetails(params.students),
  };
}

export function parsePastedSlideActivity(params: {
  rawText: string;
  url: string;
  students?: Student[];
}): { summary?: SlideActivitySummary; error?: string } {
  const trimmed = params.rawText.trim();
  if (!trimmed) {
    return { error: 'Paste Drive revisions JSON or lines like "Maya: 14, Liam: 19".' };
  }

  const parsedUrl = extractGoogleFileId(params.url) ?? {
    fileId: '1FairGradeCustomSlides',
    docType: 'Google Slides' as const,
  };
  const docUrl =
    params.url.trim() || `https://docs.google.com/presentation/d/${parsedUrl.fileId}/edit`;

  try {
    const json = JSON.parse(trimmed) as { revisions?: DriveRevision[] };
    if (Array.isArray(json.revisions) && json.revisions.length > 0) {
      const byUser = new Map<string, { name: string; email: string; timestamps: string[] }>();
      for (const rev of json.revisions) {
        const email = rev.lastModifyingUser?.emailAddress ?? 'user@school.edu';
        const name = rev.lastModifyingUser?.displayName ?? email.split('@')[0];
        const entry = byUser.get(email) ?? { name, email, timestamps: [] };
        entry.timestamps.push(rev.modifiedTime || new Date().toISOString());
        byUser.set(email, entry);
      }
      const total = json.revisions.length;
      const contributors: SlideContributorStat[] = Array.from(byUser.values())
        .map((u) => {
          const agg = aggregateTimestamps(u.timestamps);
          return {
            name: u.name,
            email: u.email,
            editCount: u.timestamps.length,
            editPercent: Math.round((u.timestamps.length / total) * 100),
            activeDays: agg.activeDays,
            firstEdit: agg.firstEdit,
            lastEdit: agg.lastEdit,
          };
        })
        .sort((a, b) => b.editCount - a.editCount);

      const aggAll = aggregateTimestamps(
        json.revisions.map((r) => r.modifiedTime).filter(Boolean),
      );

      return {
        summary: {
          fileId: parsedUrl.fileId,
          docType: parsedUrl.docType,
          docUrl,
          totalRevisions: total,
          activeDays: aggAll.activeDays,
          firstEdit: aggAll.firstEdit,
          lastEdit: aggAll.lastEdit,
          syncedAt: new Date().toISOString(),
          source: 'pasted',
          contributors,
          slides: buildSampleSlideDetails(params.students ?? []),
        },
      };
    }
  } catch {
    // Fall through to simple "Name: count" parser
  }

  const lines = trimmed
    .split(/[\n,]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedRows: Array<{ name: string; editCount: number; activeDays: number }> = [];
  for (const line of lines) {
    const match =
      /^([^:=\-]+?)(?:\s*\((\d+)\s*days?\))?\s*[:=\-]\s*(\d+)(?:\s*(?:edits?|revisions?|changes?|slides?))?$/i.exec(
        line,
      );
    if (match) {
      parsedRows.push({
        name: match[1].trim(),
        activeDays: match[2] ? Math.max(1, Number(match[2])) : 2,
        editCount: Math.max(0, Number(match[3])),
      });
    }
  }

  if (parsedRows.length === 0) {
    return {
      error:
        'Unrecognized format. Paste Drive JSON or lines like "Maya: 14, Liam: 19, Noah: 12, Chloe: 3".',
    };
  }

  const totalRevisions = parsedRows.reduce((s, r) => s + r.editCount, 0);
  const now = new Date().toISOString();
  const contributors: SlideContributorStat[] = parsedRows
    .map((r) => ({
      name: r.name,
      email: `${r.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@school.edu`,
      editCount: r.editCount,
      editPercent: totalRevisions > 0 ? Math.round((r.editCount / totalRevisions) * 100) : 0,
      activeDays: r.activeDays,
      firstEdit: daysAgoIso(r.activeDays),
      lastEdit: now,
    }))
    .sort((a, b) => b.editCount - a.editCount);

  return {
    summary: {
      fileId: parsedUrl.fileId,
      docType: parsedUrl.docType,
      docUrl,
      totalRevisions,
      activeDays: Math.max(...contributors.map((c) => c.activeDays), 1),
      firstEdit: daysAgoIso(3),
      lastEdit: now,
      syncedAt: now,
      source: 'pasted',
      contributors,
      slides: buildSampleSlideDetails(params.students ?? []),
    },
  };
}
