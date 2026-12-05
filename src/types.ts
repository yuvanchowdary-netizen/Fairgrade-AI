export type StudentRole =
  | 'Project Manager'
  | 'Researcher'
  | 'Slide Designer'
  | 'Fact Finder'
  | 'Poster Artist'
  | 'Presenter';

export const ALL_ROLES: StudentRole[] = [
  'Project Manager',
  'Researcher',
  'Slide Designer',
  'Fact Finder',
  'Poster Artist',
  'Presenter',
];

export type AgeMode = 'secondary' | 'primary';

export interface RubricWeights {
  roleAlignment: number;
  consistency: number;
  peerPulse: number;
}

export interface Student {
  id: string;
  name: string;
  role: StudentRole;
  avatarColor: string;
  email?: string;
}

export type ProofAuditConfidence = 'High' | 'Medium' | 'Low';

export interface ProofAudit {
  verified: boolean;
  confidence: ProofAuditConfidence;
  auditNote: string;
  source?: 'gemini' | 'simulated';
}

export interface ProofAttachment {
  link?: string;
  imageUrl?: string;
  imageName?: string;
  fileDataUrl?: string;
  fileBase64?: string;
  fileName?: string;
  fileMimeType?: string;
  fileSize?: number;
  textSnippet?: string;
}

export interface TeamworkPulse {
  rating: number;
  targetTeammate: string;
  feedback: string;
}

export interface CheckIn {
  id: string;
  studentId: string;
  studentName: string;
  role: StudentRole;
  summary: string;
  clarification?: string;
  proof: ProofAttachment;
  proofAudit?: ProofAudit;
  teamwork: TeamworkPulse;
  timestamp: string;
  nudgeQuestion?: string;
  authorEmail?: string;
}

export type RoleAlignment = 'High' | 'Medium' | 'Low';
export type ConsistencyStatus = 'Steady Progress' | 'Last-Minute Rush';

export interface StudentGradingCard {
  studentId: string;
  studentName: string;
  role: StudentRole;
  roleAlignment: RoleAlignment;
  consistency: ConsistencyStatus;
  contributions: string[];
  fairnessAlert: string | null;
  suggestedScore: number;
}

export interface TeacherOverride {
  finalScore: number;
  comment: string;
}

export interface GradingReport {
  generatedAt: string;
  source: 'gemini' | 'simulated';
  fallbackReason?: string;
  projectSummary: string;
  cards: StudentGradingCard[];
}

export interface AuthUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  isSimulated: boolean;
}

export interface SlideContributorStat {
  name: string;
  email: string;
  editCount: number;
  editPercent: number;
  activeDays: number;
  firstEdit: string;
  lastEdit: string;
}

export type SlideStatus = 'Complete' | 'Incomplete' | 'Off-Role';

export interface SlideDetail {
  slideNumber: number;
  title: string;
  bodyText: string;
  contributorName: string;
  contributorRole: StudentRole | 'Team';
  status: SlideStatus;
  statusNote?: string;
}

export interface SlideActivitySummary {
  fileId: string;
  docType: 'Google Slides' | 'Google Doc';
  docUrl: string;
  totalRevisions: number;
  activeDays: number;
  firstEdit: string;
  lastEdit: string;
  syncedAt: string;
  source: 'drive-api' | 'simulated' | 'pasted';
  contributors: SlideContributorStat[];
  slides?: SlideDetail[];
}

export interface RoomState {
  roomCode: string;
  projectName: string;
  students: Student[];
  checkIns: CheckIn[];
  overrides: Record<string, TeacherOverride>;
  sharedDocUrl: string;
  slideActivity: SlideActivitySummary | null;
  updatedAt: string;
}

export type ActiveTab = 'checkin' | 'report';
