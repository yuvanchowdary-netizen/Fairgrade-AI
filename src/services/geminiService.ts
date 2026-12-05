import { GoogleGenAI, Type } from '@google/genai';
import type {
  CheckIn,
  ConsistencyStatus,
  GradingReport,
  ProofAttachment,
  ProofAudit,
  ProofAuditConfidence,
  RoleAlignment,
  SlideActivitySummary,
  Student,
  StudentGradingCard,
  StudentRole,
} from '../types';
import { countWords } from '../utils/roleStyles';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
const STORAGE_KEY = 'fairgrade_gemini_api_key';
const SERVER_PROXY_ENDPOINT = '/api/gemini';

let serverProxyConfiguredCache: boolean | null = null;

export async function checkServerGeminiProxy(): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  try {
    const res = await fetch(SERVER_PROXY_ENDPOINT, { method: 'GET' });
    if (!res.ok) {
      serverProxyConfiguredCache = false;
      return false;
    }
    const data = (await res.json()) as { serverKeyConfigured?: boolean };
    serverProxyConfiguredCache = Boolean(data.serverKeyConfigured);
    return serverProxyConfiguredCache;
  } catch {
    serverProxyConfiguredCache = false;
    return false;
  }
}

export function isServerGeminiProxyActive(): boolean {
  return serverProxyConfiguredCache === true;
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function getEnvApiKey(): string {
  return (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';
}

export function getEffectiveApiKey(): string {
  return getStoredApiKey() || getEnvApiKey();
}

export function getApiKeySource(): 'localStorage' | 'server' | 'env' | 'none' {
  if (getStoredApiKey()) return 'localStorage';
  if (serverProxyConfiguredCache === true) return 'server';
  if (getEnvApiKey()) return 'env';
  return 'none';
}

async function invokeGeminiModel(params: {
  contents: unknown;
  config?: Record<string, unknown>;
}): Promise<string | null> {
  const storedKey = getStoredApiKey();
  if (storedKey) {
    const ai = new GoogleGenAI({ apiKey: storedKey });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: params.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
      config: params.config as Parameters<typeof ai.models.generateContent>[0]['config'],
    });
    return response.text?.trim() ?? null;
  }

  if (serverProxyConfiguredCache !== false && typeof fetch !== 'undefined') {
    try {
      const res = await fetch(SERVER_PROXY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: params.contents, config: params.config }),
      });
      if (res.ok) {
        serverProxyConfiguredCache = true;
        const data = (await res.json()) as { text?: string };
        return data.text?.trim() ?? null;
      }
      if (res.status === 404 || res.status === 503) {
        serverProxyConfiguredCache = false;
      }
    } catch {
      serverProxyConfiguredCache = false;
    }
  }

  const envKey = getEnvApiKey();
  if (!envKey) return null;

  const ai = new GoogleGenAI({ apiKey: envKey });
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: params.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
    config: params.config as Parameters<typeof ai.models.generateContent>[0]['config'],
  });
  return response.text?.trim() ?? null;
}

export function saveApiKey(key: string): void {
  const trimmed = key.trim();
  if (trimmed) {
    localStorage.setItem(STORAGE_KEY, trimmed);
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export function clearApiKey(): void {
  localStorage.removeItem(STORAGE_KEY);
}

const ROLE_NUDGE_DEFAULTS: Record<StudentRole, string> = {
  'Project Manager': 'Which milestone, teammate check-in, or timeline update did you organize today?',
  Researcher: 'Which specific fact, measurement, or source link did you uncover today?',
  'Slide Designer': 'Which slide numbers, layout, or visual chart did you finish today?',
  'Fact Finder': 'Which claim did you verify today, and what source confirmed it?',
  'Poster Artist': 'Which section, diagram, or visual element of the poster did you complete today?',
  Presenter: 'Which speaking section, cue card, or physical demo prop did you prepare today?',
};

function buildSimulatedNudge(role: StudentRole, draftText: string): string {
  const lower = draftText.toLowerCase();
  if (lower.includes('slide') || lower.includes('font') || lower.includes('deck')) {
    return 'Which specific slide numbers or diagrams did you update or finish today?';
  }
  if (lower.includes('helped') || lower.includes('stuff') || lower.includes('work')) {
    return `What concrete task for your ${role} role did you finish today (for example, a specific slide, source, or model part)?`;
  }
  if (lower.includes('model') || lower.includes('built') || lower.includes('poster')) {
    return 'Which part of the physical model or poster did you build today, and can you snap a quick photo?';
  }
  return ROLE_NUDGE_DEFAULTS[role];
}

export async function generateSmartNudge(params: {
  studentName: string;
  role: StudentRole;
  draftText: string;
}): Promise<{ question: string; source: 'gemini' | 'simulated' }> {
  try {
    const prompt = [
      `You are a friendly, encouraging school group-project coach helping a student write a clearer progress check-in.`,
      `Student name: ${params.studentName}`,
      `Assigned role: ${params.role}`,
      `Student's vague update: "${params.draftText}"`,
      `Ask ONE short, friendly, specific follow-up question (under 20 words) that nudges them to name the exact slide, fact, source, or physical artifact they worked on. Return only the single question sentence.`,
    ].join('\n');

    const raw = await invokeGeminiModel({ contents: prompt });
    const text = raw?.replace(/^["']|["']$/g, '');
    if (text && text.length > 8) {
      return { question: text, source: 'gemini' };
    }
    return {
      question: buildSimulatedNudge(params.role, params.draftText),
      source: 'simulated',
    };
  } catch {
    return {
      question: buildSimulatedNudge(params.role, params.draftText),
      source: 'simulated',
    };
  }
}

function formatBytesShort(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'unknown size';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normalizeInlineMime(mime?: string, fileName?: string): string {
  const lower = (mime ?? '').toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  if (lower === 'image/png' || lower === 'image/jpeg' || lower === 'image/webp') return lower;
  if (lower === 'application/pdf' || fileName?.toLowerCase().endsWith('.pdf')) {
    return 'application/pdf';
  }
  if (
    lower === 'text/plain' ||
    lower === 'text/markdown' ||
    fileName?.toLowerCase().endsWith('.md') ||
    fileName?.toLowerCase().endsWith('.txt')
  ) {
    return 'text/plain';
  }
  return lower || 'application/octet-stream';
}

function buildSimulatedProofAudit(params: {
  studentName: string;
  role: StudentRole;
  summary: string;
  proof: ProofAttachment;
}): ProofAudit {
  const fileName = params.proof.fileName ?? params.proof.imageName ?? 'uploaded-file';
  const sizeLabel = formatBytesShort(params.proof.fileSize);
  const mime = params.proof.fileMimeType ?? '';
  const isPdf = mime === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf');
  const isText =
    mime.startsWith('text/') ||
    fileName.toLowerCase().endsWith('.md') ||
    fileName.toLowerCase().endsWith('.txt');

  if (isPdf) {
    return {
      verified: true,
      confidence: 'Medium',
      auditNote: `Simulated Audit: Attached PDF "${fileName}" (${sizeLabel}) logged for ${params.role}. Add a Gemini API key to inspect full PDF page contents.`,
      source: 'simulated',
    };
  }

  if (isText) {
    const snippetWords = countWords(params.proof.textSnippet ?? '');
    const verified = snippetWords >= 6;
    return {
      verified,
      confidence: verified ? 'High' : 'Low',
      auditNote: verified
        ? `Verified: Attached notes file "${fileName}" (${sizeLabel}) contains substantive text aligned with ${params.role} progress.`
        : `Needs Review: Text file "${fileName}" appears very brief (${snippetWords} words).`,
      source: 'simulated',
    };
  }

  return {
    verified: true,
    confidence: 'Medium',
    auditNote: `Simulated Audit: Image "${fileName}" (${sizeLabel}) attached as visual proof for ${params.role} ("${params.summary.slice(0, 60)}").`,
    source: 'simulated',
  };
}

export async function runGenuineProofAudit(params: {
  studentName: string;
  role: StudentRole;
  summary: string;
  proof: ProofAttachment;
}): Promise<ProofAudit | undefined> {
  const hasAnyFile = Boolean(
    params.proof.fileBase64 || params.proof.fileName || params.proof.imageName,
  );
  if (!hasAnyFile) return undefined;

  if (!params.proof.fileBase64 || !params.proof.fileMimeType) {
    return buildSimulatedProofAudit(params);
  }

  try {
    const inlineMime = normalizeInlineMime(
      params.proof.fileMimeType,
      params.proof.fileName ?? params.proof.imageName,
    );

    const promptText = [
      `You are FairGrade AI performing a Genuine Proof Audit on a student's uploaded project deliverable.`,
      `Student: ${params.studentName}`,
      `Assigned Role: ${params.role}`,
      `Student Check-In Text: "${params.summary}"`,
      `Attached File Name: "${params.proof.fileName ?? params.proof.imageName ?? 'attachment'}"`,
      `Inspect the actual attached file carefully. Determine:`,
      `1. verified (boolean): Does the file show real, relevant student project work (not blank, unrelated meme, or empty placeholder)?`,
      `2. confidence ("High" | "Medium" | "Low"): How clearly does the file confirm genuine work matching their ${params.role} role?`,
      `3. auditNote (string, 1 concise sentence starting with "Verified:" or "Needs Review:"): Describe what you actually see inside the image, PDF, or text file and whether it aligns with their ${params.role} role.`,
    ].join('\n');

    const raw = await invokeGeminiModel({
      contents: [
        promptText,
        {
          inlineData: {
            data: params.proof.fileBase64,
            mimeType: inlineMime,
          },
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verified: { type: Type.BOOLEAN },
            confidence: {
              type: Type.STRING,
              enum: ['High', 'Medium', 'Low'],
            },
            auditNote: { type: Type.STRING },
          },
          required: ['verified', 'confidence', 'auditNote'],
        },
      },
    });
    if (!raw) return buildSimulatedProofAudit(params);

    const parsed = JSON.parse(raw) as {
      verified?: boolean;
      confidence?: string;
      auditNote?: string;
    };

    const confidence: ProofAuditConfidence =
      parsed.confidence === 'High' ||
      parsed.confidence === 'Medium' ||
      parsed.confidence === 'Low'
        ? parsed.confidence
        : 'Medium';

    return {
      verified: Boolean(parsed.verified),
      confidence,
      auditNote:
        parsed.auditNote?.trim() ||
        `Verified: Attachment reviewed for ${params.role}.`,
      source: 'gemini',
    };
  } catch {
    return buildSimulatedProofAudit(params);
  }
}

const ROLE_KEYWORDS: Record<StudentRole, string[]> = {
  'Project Manager': [
    'timeline',
    'milestone',
    'checklist',
    'schedule',
    'deadline',
    'coord',
    'rehearsal',
    'rubric',
    'task',
  ],
  Researcher: [
    'efficiency',
    'solar',
    'wind',
    'dataset',
    'nrel',
    'iea',
    'betz',
    'ratio',
    'citation',
    'bibliography',
    'source',
    'calculat',
    'research',
  ],
  'Slide Designer': [
    'slide',
    'deck',
    'layout',
    'diagram',
    'chart',
    'visual',
    'graphic',
    'theme',
    'template',
  ],
  'Fact Finder': ['verify', 'fact', 'source', 'statistic', 'data', 'cite', 'check'],
  'Poster Artist': ['poster', 'sketch', 'draw', 'illustration', 'banner', 'layout', 'color', 'paint'],
  Presenter: ['present', 'script', 'cue', 'rehears', 'speech', 'demo', 'model', 'prop', 'turbine'],
};

function computeSimulatedReport(params: {
  projectName: string;
  students: Student[];
  checkIns: CheckIn[];
  slideActivity: SlideActivitySummary | null;
  fallbackReason?: string;
}): GradingReport {
  const { projectName, students, checkIns, slideActivity, fallbackReason } = params;

  const cards: StudentGradingCard[] = students.map((student) => {
    const logs = checkIns
      .filter((c) => c.studentId === student.id)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const incomingRatings = checkIns.filter(
      (c) =>
        c.studentId !== student.id &&
        c.teamwork.targetTeammate.toLowerCase() === student.name.toLowerCase(),
    );
    const avgIncomingRating =
      incomingRatings.length > 0
        ? incomingRatings.reduce((sum, r) => sum + r.teamwork.rating, 0) / incomingRatings.length
        : null;

    const slideStat = slideActivity?.contributors.find(
      (c) =>
        c.name.toLowerCase().includes(student.name.toLowerCase()) ||
        (student.email && c.email.toLowerCase() === student.email.toLowerCase()),
    );

    const hasFileProof = logs.some((l) =>
      Boolean(l.proof.imageUrl || l.proof.fileDataUrl || l.proof.fileName),
    );
    const verifiedAudits = logs.filter((l) => l.proofAudit?.verified);
    const linkLogs = logs.filter((l) => Boolean(l.proof.link));
    const totalWords = logs.reduce(
      (sum, l) => sum + countWords(l.summary) + countWords(l.clarification ?? ''),
      0,
    );
    const avgWords = logs.length > 0 ? totalWords / logs.length : 0;

    let consistency: ConsistencyStatus = 'Last-Minute Rush';
    if (logs.length >= 2) {
      const first = new Date(logs[0].timestamp).getTime();
      const last = new Date(logs[logs.length - 1].timestamp).getTime();
      if (last - first >= 18 * 60 * 60 * 1000) {
        consistency = 'Steady Progress';
      }
    } else if (logs.length === 1 && hasFileProof) {
      const hoursBeforeNow = (Date.now() - new Date(logs[0].timestamp).getTime()) / (1000 * 60 * 60);
      if (hoursBeforeNow >= 6) {
        consistency = 'Steady Progress';
      }
    }
    if (slideStat && slideStat.activeDays >= 3) {
      consistency = 'Steady Progress';
    }

    const combinedText = logs
      .map((l) => `${l.summary} ${l.clarification ?? ''}`.toLowerCase())
      .join(' ');
    const roleHits = ROLE_KEYWORDS[student.role].filter((kw) => combinedText.includes(kw)).length;

    let roleAlignment: RoleAlignment = 'Low';
    if (logs.length === 0 && !slideStat) {
      roleAlignment = 'Low';
    } else if (
      (roleHits >= 2 && (avgWords >= 10 || linkLogs.length > 0)) ||
      verifiedAudits.length > 0 ||
      (hasFileProof && (slideStat?.editPercent ?? 0) >= 15)
    ) {
      roleAlignment = 'High';
    } else if (
      roleHits >= 1 ||
      avgWords >= 8 ||
      linkLogs.length > 0 ||
      hasFileProof ||
      (slideStat?.editPercent ?? 0) >= 20
    ) {
      roleAlignment = 'Medium';
    }

    const contributions: string[] = [];
    if (logs.length === 0) {
      contributions.push('No check-ins logged yet for this project cycle.');
    } else {
      for (const log of logs.slice(0, 2)) {
        const text = log.clarification ? `${log.summary} (${log.clarification})` : log.summary;
        const auditSnippet = log.proofAudit
          ? ` [AI Proof Audit (${log.proofAudit.confidence}): ${log.proofAudit.auditNote}]`
          : log.proof.imageName || log.proof.fileName
            ? ` [Attached file: ${log.proof.fileName ?? log.proof.imageName}]`
            : log.proof.link
              ? ` [Linked proof]`
              : '';
        contributions.push(`${text}${auditSnippet}`);
      }
    }

    if (slideStat) {
      contributions.push(
        `${slideActivity?.docType ?? 'Google Slides'} activity: ${slideStat.editCount} revisions (${slideStat.editPercent}% of team edits) across ${slideStat.activeDays} active day(s).`,
      );
    } else if (logs.length > 2) {
      contributions.push(
        `Logged ${logs.length} check-ins total with ${linkLogs.length} proof link(s) across multiple project days.`,
      );
    } else if (hasFileProof && logs.length === 1) {
      const teammatePraise = incomingRatings.find(
        (r) =>
          r.teamwork.feedback.toLowerCase().includes('model') ||
          r.teamwork.feedback.toLowerCase().includes('prop') ||
          r.teamwork.feedback.toLowerCase().includes('turbine'),
      );
      if (teammatePraise) {
        contributions.push(
          `Corroborated by ${teammatePraise.studentName}: "${teammatePraise.teamwork.feedback}"`,
        );
      }
    } else if (linkLogs.length === 0 && !hasFileProof && contributions.length < 3) {
      contributions.push(
        'No Google Doc, Slides link, or uploaded file provided as verifiable proof of work.',
      );
    }

    // Fairness Alerts combining check-ins, Proof Audit, Peer Ratings, and Slides Edit %
    let fairnessAlert: string | null = null;
    if (hasFileProof && logs.length <= 2 && totalWords < 16) {
      const fileLabel =
        logs.find((l) => l.proof.fileName || l.proof.imageName)?.proof.fileName ??
        logs.find((l) => l.proof.imageName)?.proof.imageName ??
        'physical model photo';
      fairnessAlert = `Offline Contributor Protected: ${student.name} logged only ${logs.length} short text update, but submitted audited file evidence (${fileLabel}). Ensure hands-on offline building work receives full credit.`;
    } else if (
      avgIncomingRating !== null &&
      avgIncomingRating >= 4.5 &&
      avgWords < 7 &&
      linkLogs.length === 0 &&
      !hasFileProof
    ) {
      const slideDetail = slideStat
        ? ` and only ${slideStat.editPercent}% (${slideStat.editCount} revisions) in the shared ${slideActivity?.docType ?? 'Slides'}`
        : '';
      fairnessAlert = `Peer-Rating Mismatch: ${student.name} received ${avgIncomingRating.toFixed(1)}/5 teammate ratings, but logged only vague last-minute updates (${logs.map((l) => `"${l.summary}"`).join(', ')}) with zero file uploads${slideDetail}.`;
    } else if (
      slideStat &&
      slideStat.editPercent <= 10 &&
      student.role === 'Slide Designer'
    ) {
      fairnessAlert = `Role vs. Slides Edit Discrepancy: Assigned Slide Designer accounts for only ${slideStat.editPercent}% (${slideStat.editCount} edits) of shared Google Slides activity.`;
    } else if (logs.length === 0) {
      fairnessAlert = `Missing Evidence: ${student.name} has zero recorded check-ins. Verify offline participation before finalizing score.`;
    }

    let score = 60;
    if (logs.length === 0 && !slideStat) {
      score = 50;
    } else {
      if (roleAlignment === 'High') score += 17;
      else if (roleAlignment === 'Medium') score += 9;

      if (consistency === 'Steady Progress') score += 9;
      if (linkLogs.length >= 2) score += 5;
      else if (linkLogs.length === 1) score += 3;

      if (verifiedAudits.length > 0) score += 8;
      else if (hasFileProof) score += 6;

      if (slideStat) {
        if (slideStat.editPercent >= 25) score += 6;
        else if (slideStat.editPercent >= 15) score += 4;
        else if (slideStat.editPercent <= 8 && student.role === 'Slide Designer') score -= 4;
      }

      if (avgWords >= 12) score += 2;
      if (avgIncomingRating !== null && avgIncomingRating >= 4.5 && roleAlignment !== 'Low') {
        score += 2;
      }
      if (roleAlignment === 'Low' && consistency === 'Last-Minute Rush') {
        score = Math.min(score, 66);
      }
    }
    const suggestedScore = Math.max(45, Math.min(98, Math.round(score)));

    return {
      studentId: student.id,
      studentName: student.name,
      role: student.role,
      roleAlignment,
      consistency,
      contributions: contributions.slice(0, 3),
      fairnessAlert,
      suggestedScore,
    };
  });

  const slidesNote = slideActivity
    ? ` and ${slideActivity.totalRevisions} ${slideActivity.docType} revisions`
    : '';

  return {
    generatedAt: new Date().toISOString(),
    source: 'simulated',
    fallbackReason,
    projectSummary: `Analyzed ${checkIns.length} check-ins${slidesNote} across ${students.length} students in "${projectName}". Combined manual logs, multimodal Proof Audits, and Google Slides revision shares.`,
    cards,
  };
}

function parseDataUrlInline(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp)|application\/pdf);base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
    data: match[2],
  };
}

export async function generateGradingReport(params: {
  projectName: string;
  students: Student[];
  checkIns: CheckIn[];
  slideActivity: SlideActivitySummary | null;
}): Promise<GradingReport> {
  if (params.students.length === 0) {
    return computeSimulatedReport(params);
  }

  try {

    const studentSummaries = params.students.map((student) => {
      const logs = params.checkIns
        .filter((c) => c.studentId === student.id)
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      const incomingPeerRatings = params.checkIns
        .filter(
          (c) =>
            c.studentId !== student.id &&
            c.teamwork.targetTeammate.toLowerCase() === student.name.toLowerCase(),
        )
        .map((c) => ({
          from: c.studentName,
          rating: c.teamwork.rating,
          feedback: c.teamwork.feedback,
        }));

      const slideStat = params.slideActivity?.contributors.find(
        (c) =>
          c.name.toLowerCase().includes(student.name.toLowerCase()) ||
          (student.email && c.email.toLowerCase() === student.email.toLowerCase()),
      );

      return {
        studentId: student.id,
        name: student.name,
        assignedRole: student.role,
        googleSlidesActivity: slideStat
          ? {
              editCount: slideStat.editCount,
              editPercent: `${slideStat.editPercent}%`,
              activeDays: slideStat.activeDays,
              firstEdit: slideStat.firstEdit,
              lastEdit: slideStat.lastEdit,
            }
          : null,
        checkIns: logs.map((l) => ({
          timestamp: l.timestamp,
          update: l.clarification ? `${l.summary} | Clarified: ${l.clarification}` : l.summary,
          proofLink: l.proof.link ?? null,
          attachedFileName: l.proof.fileName ?? l.proof.imageName ?? null,
          aiProofAudit: l.proofAudit
            ? {
                verified: l.proofAudit.verified,
                confidence: l.proofAudit.confidence,
                auditNote: l.proofAudit.auditNote,
              }
            : null,
          outgoingTeamworkRating: `${l.teamwork.rating}/5 for ${l.teamwork.targetTeammate}: ${l.teamwork.feedback}`,
        })),
        incomingPeerRatings,
      };
    });

    const slidesContext = params.slideActivity
      ? `Shared ${params.slideActivity.docType} (${params.slideActivity.docUrl}): ${params.slideActivity.totalRevisions} total revisions across ${params.slideActivity.activeDays} active days. Per-student edit percentages are included in each student's googleSlidesActivity field.`
      : 'No shared Google Slides/Doc revision history synced yet.';

    const promptText = `You are FairGrade AI, an objective K-12 grading assistant for group projects.
Analyze all check-ins, timestamps, AI Proof Audit results on uploaded files/photos, peer ratings, AND Google Slides/Docs edit percentages for "${params.projectName}".

${slidesContext}

Grading Fairness Rules:
1. Evaluate roleAlignment ("High", "Medium", or "Low") combining logged evidence, AI Proof Audit results, and Google Slides edit share for their role.
2. Evaluate consistency ("Steady Progress" vs "Last-Minute Rush") based on timestamp spread across check-ins AND Google Slides activeDays.
3. Cite 2-3 concrete contributions referencing logged text, links, audited files/photos, and Google Slides edit percentages.
4. Generate a fairnessAlert whenever:
   - A student has few/short text logs BUT submitted audited file/photo proof of offline physical work (protect them from unfair penalties!).
   - A student received high peer ratings (e.g. 5/5) despite vague last-minute logs, missing proof uploads, or low Google Slides edit percentage.
   - Otherwise set fairnessAlert to null.
5. Suggest a fair score out of 100 combining manual check-ins, audited uploads, and Google Slides edit percentages.

Student Data:
${JSON.stringify(studentSummaries, null, 2)}`;

    const contents: Array<string | { inlineData: { mimeType: string; data: string } }> = [promptText];

    for (const ci of params.checkIns) {
      const candidateUrl = ci.proof.fileDataUrl ?? ci.proof.imageUrl;
      if (candidateUrl) {
        const parsed = parseDataUrlInline(candidateUrl);
        if (parsed) {
          contents.push(`Attachment uploaded by ${ci.studentName} (${ci.role}):`);
          contents.push({ inlineData: parsed });
        }
      }
    }

    const rawText = await invokeGeminiModel({
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectSummary: {
              type: Type.STRING,
              description: '2-sentence overview combining check-ins, audited files, and Slides edit breakdown.',
            },
            cards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  studentId: { type: Type.STRING },
                  studentName: { type: Type.STRING },
                  roleAlignment: {
                    type: Type.STRING,
                    enum: ['High', 'Medium', 'Low'],
                  },
                  consistency: {
                    type: Type.STRING,
                    enum: ['Steady Progress', 'Last-Minute Rush'],
                  },
                  contributions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  fairnessAlert: {
                    type: Type.STRING,
                    nullable: true,
                  },
                  suggestedScore: {
                    type: Type.INTEGER,
                  },
                },
                required: [
                  'studentId',
                  'studentName',
                  'roleAlignment',
                  'consistency',
                  'contributions',
                  'suggestedScore',
                ],
              },
            },
          },
          required: ['projectSummary', 'cards'],
        },
      },
    });

    if (!rawText) {
      return computeSimulatedReport(params);
    }

    const parsed = JSON.parse(rawText) as {
      projectSummary?: string;
      cards?: Array<{
        studentId?: string;
        studentName?: string;
        roleAlignment?: string;
        consistency?: string;
        contributions?: string[];
        fairnessAlert?: string | null;
        suggestedScore?: number;
      }>;
    };

    if (!Array.isArray(parsed.cards) || parsed.cards.length === 0) {
      throw new Error('Structured JSON response did not include student cards.');
    }

    const simulatedFallback = computeSimulatedReport(params);
    const normalizedCards: StudentGradingCard[] = params.students.map((student) => {
      const matched = parsed.cards?.find(
        (c) =>
          c.studentId === student.id ||
          c.studentName?.toLowerCase() === student.name.toLowerCase(),
      );
      const fallbackCard = simulatedFallback.cards.find((c) => c.studentId === student.id)!;

      if (!matched) return fallbackCard;

      const roleAlignment: RoleAlignment =
        matched.roleAlignment === 'High' ||
        matched.roleAlignment === 'Medium' ||
        matched.roleAlignment === 'Low'
          ? matched.roleAlignment
          : fallbackCard.roleAlignment;

      const consistency: ConsistencyStatus =
        matched.consistency === 'Steady Progress' ||
        matched.consistency === 'Last-Minute Rush'
          ? matched.consistency
          : fallbackCard.consistency;

      const contributions =
        Array.isArray(matched.contributions) && matched.contributions.length > 0
          ? matched.contributions.slice(0, 3)
          : fallbackCard.contributions;

      const suggestedScore =
        typeof matched.suggestedScore === 'number' && !Number.isNaN(matched.suggestedScore)
          ? Math.max(0, Math.min(100, Math.round(matched.suggestedScore)))
          : fallbackCard.suggestedScore;

      return {
        studentId: student.id,
        studentName: student.name,
        role: student.role,
        roleAlignment,
        consistency,
        contributions,
        fairnessAlert:
          typeof matched.fairnessAlert === 'string' && matched.fairnessAlert.trim().length > 0
            ? matched.fairnessAlert.trim()
            : null,
        suggestedScore,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      source: 'gemini',
      projectSummary: parsed.projectSummary?.trim() || simulatedFallback.projectSummary,
      cards: normalizedCards,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    return computeSimulatedReport({
      ...params,
      fallbackReason: `Using simulated fair-grading analysis (${message}).`,
    });
  }
}
