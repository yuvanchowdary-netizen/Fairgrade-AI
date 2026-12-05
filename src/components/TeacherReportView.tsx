import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  FileCheck2,
  Layers,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  CheckIn,
  ConsistencyStatus,
  GradingReport,
  RoleAlignment,
  RubricWeights,
  SlideActivitySummary,
  SlideStatus,
  Student,
  StudentGradingCard,
  TeacherOverride,
} from '../types';
import { formatTimestamp } from '../utils/dateFormat';
import { ROLE_STYLES, getInitials } from '../utils/roleStyles';

interface TeacherReportViewProps {
  roomCode: string;
  projectName: string;
  students: Student[];
  checkIns: CheckIn[];
  slideActivity: SlideActivitySummary | null;
  report: GradingReport | null;
  isGenerating: boolean;
  overrides: Record<string, TeacherOverride>;
  onGenerateReport: () => void;
  onUpdateOverride: (studentId: string, next: TeacherOverride) => void;
  onResetOverride: (studentId: string) => void;
}

const DEFAULT_WEIGHTS: RubricWeights = {
  roleAlignment: 50,
  consistency: 30,
  peerPulse: 20,
};

function alignmentBadgeClass(alignment: RoleAlignment): string {
  switch (alignment) {
    case 'High':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'Medium':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'Low':
      return 'border-rose-200 bg-rose-50 text-rose-700';
  }
}

function consistencyBadgeClass(consistency: ConsistencyStatus): string {
  return consistency === 'Steady Progress'
    ? 'border-teal-200 bg-teal-50 text-teal-700'
    : 'border-orange-200 bg-orange-50 text-orange-800';
}

function slideStatusBadgeClass(status: SlideStatus): string {
  switch (status) {
    case 'Complete':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'Incomplete':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'Off-Role':
      return 'border-rose-200 bg-rose-50 text-rose-700';
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function TeacherReportView({
  roomCode,
  projectName,
  students,
  checkIns,
  slideActivity,
  report,
  isGenerating,
  overrides,
  onGenerateReport,
  onUpdateOverride,
  onResetOverride,
}: TeacherReportViewProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [weights, setWeights] = useState<RubricWeights>(DEFAULT_WEIGHTS);

  const activeRoles = useMemo(() => {
    return Array.from(new Set(students.map((s) => s.role)));
  }, [students]);

  const studentStats = useMemo(() => {
    const stats = new Map<
      string,
      {
        logCount: number;
        hasPhoto: boolean;
        verifiedAudits: number;
        avgPeerRating: number | null;
        slidesPercent: number | null;
        slidesEdits: number | null;
      }
    >();
    for (const s of students) {
      const logs = checkIns.filter((c) => c.studentId === s.id);
      const incoming = checkIns.filter(
        (c) =>
          c.studentId !== s.id &&
          c.teamwork.targetTeammate.toLowerCase() === s.name.toLowerCase(),
      );
      const avgPeerRating =
        incoming.length > 0
          ? incoming.reduce((acc, item) => acc + item.teamwork.rating, 0) / incoming.length
          : null;

      const slideStat = slideActivity?.contributors.find(
        (c) =>
          c.name.toLowerCase().includes(s.name.toLowerCase()) ||
          (s.email && c.email.toLowerCase() === s.email.toLowerCase()),
      );

      stats.set(s.id, {
        logCount: logs.length,
        hasPhoto: logs.some((l) => Boolean(l.proof.imageUrl || l.proof.fileName)),
        verifiedAudits: logs.filter((l) => l.proofAudit?.verified).length,
        avgPeerRating,
        slidesPercent: slideStat ? slideStat.editPercent : null,
        slidesEdits: slideStat ? slideStat.editCount : null,
      });
    }
    return stats;
  }, [students, checkIns, slideActivity]);

  const totalWeight = weights.roleAlignment + weights.consistency + weights.peerPulse;
  const normalizedWeights = useMemo(() => {
    if (totalWeight <= 0) {
      return { roleAlignment: 34, consistency: 33, peerPulse: 33 };
    }
    return {
      roleAlignment: Math.round((weights.roleAlignment / totalWeight) * 100),
      consistency: Math.round((weights.consistency / totalWeight) * 100),
      peerPulse: Math.round((weights.peerPulse / totalWeight) * 100),
    };
  }, [weights, totalWeight]);

  const computeWeightedScore = (card: StudentGradingCard): number => {
    const stats = studentStats.get(card.studentId);
    const baseRole =
      card.roleAlignment === 'High' ? 96 : card.roleAlignment === 'Medium' ? 76 : 54;
    const roleBonus =
      (stats && stats.verifiedAudits > 0 ? 3 : 0) +
      (stats?.slidesPercent !== null && stats?.slidesPercent !== undefined && stats.slidesPercent >= 25
        ? 2
        : 0);
    const roleScore = Math.min(100, baseRole + roleBonus);

    const consistencyScore = card.consistency === 'Steady Progress' ? 95 : 60;
    const peerScore =
      stats?.avgPeerRating !== null && stats?.avgPeerRating !== undefined
        ? (stats.avgPeerRating / 5) * 100
        : 80;

    const denom = totalWeight > 0 ? totalWeight : 1;
    const raw =
      (roleScore * weights.roleAlignment +
        consistencyScore * weights.consistency +
        peerScore * weights.peerPulse) /
      denom;

    return Math.max(0, Math.min(100, Math.round(raw)));
  };

  const handleExportCsv = () => {
    if (!report) return;
    const headers = [
      'Student Name',
      'Role',
      'Weighted Score',
      'AI Suggested Score',
      'Teacher Final Score',
      'Role Alignment',
      'Consistency',
      'Slides Edit %',
      'AI Summary',
      'Teacher Override Notes',
    ];

    const rows = report.cards.map((card) => {
      const weightedScore = computeWeightedScore(card);
      const override = overrides[card.studentId];
      const finalScore = override?.finalScore ?? weightedScore;
      const stats = studentStats.get(card.studentId);
      const slidesPct =
        stats?.slidesPercent !== null && stats?.slidesPercent !== undefined
          ? `${stats.slidesPercent}%`
          : 'N/A';
      const aiSummary = [
        ...card.contributions,
        card.fairnessAlert ? `Fairness Alert: ${card.fairnessAlert}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      return [
        card.studentName,
        card.role,
        weightedScore,
        card.suggestedScore,
        finalScore,
        card.roleAlignment,
        card.consistency,
        slidesPct,
        aiSummary,
        override?.comment ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fairgrade-report-${roomCode.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = async () => {
    if (!report) return;
    const lines = [
      `FairGrade AI Report — ${projectName}`,
      `Rubric Weights: Role Alignment ${normalizedWeights.roleAlignment}% | Consistency ${normalizedWeights.consistency}% | Peer Pulse ${normalizedWeights.peerPulse}%`,
      `Generated: ${formatTimestamp(report.generatedAt)} (${report.source === 'gemini' ? 'Gemini AI' : 'Simulated Mode'})`,
      '',
      report.projectSummary,
      '',
      ...report.cards.map((card) => {
        const weighted = computeWeightedScore(card);
        const override = overrides[card.studentId];
        const finalScore = override?.finalScore ?? weighted;
        const comment = override?.comment?.trim() ? `\n  Teacher Comment: ${override.comment}` : '';
        const alert = card.fairnessAlert ? `\n  Fairness Alert: ${card.fairnessAlert}` : '';
        return [
          `${card.studentName} (${card.role}) — Final Grade: ${finalScore}/100 (Weighted: ${weighted}, AI Suggested: ${card.suggestedScore})`,
          `  Role Alignment: ${card.roleAlignment} | Consistency: ${card.consistency}`,
          ...card.contributions.map((c) => `  • ${c}`),
          alert,
          comment,
        ]
          .filter(Boolean)
          .join('\n');
      }),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Clipboard may be restricted in headless contexts
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-3">
            <div>
              <span className="text-xs font-bold tracking-wider text-indigo-600 uppercase">
                Teacher Grading Dashboard
              </span>
              <h2 className="mt-0.5 text-xl font-bold text-slate-900">{projectName}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                <FileCheck2 className="h-4 w-4 text-indigo-600" />
                <span className="text-xs font-medium text-slate-500">Total Check-Ins:</span>
                <span className="text-sm font-bold text-slate-900">{checkIns.length}</span>
              </div>

              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                <Users className="h-4 w-4 text-emerald-600" />
                <span className="text-xs font-medium text-slate-500">Active Roles:</span>
                <span className="text-sm font-bold text-slate-900">{activeRoles.length}</span>
              </div>

              {slideActivity && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2">
                  <BarChart3 className="h-4 w-4 text-amber-600" />
                  <span className="text-xs font-medium text-amber-800">
                    {slideActivity.docType}:
                  </span>
                  <span className="text-sm font-bold text-amber-950">
                    {slideActivity.totalRevisions} edits
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activeRoles.map((role) => {
                const style = ROLE_STYLES[role];
                return (
                  <span
                    key={role}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${style.dotColor}`} />
                    {role}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {report && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
                >
                  <Download className="h-4 w-4 text-emerald-600" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
                >
                  <Printer className="h-4 w-4 text-slate-600" />
                  <span>Print Report</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-slate-500" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onGenerateReport}
              disabled={isGenerating || students.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Analyzing Check-Ins...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Generate Fair Grading Summary</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Customizable Teacher Rubric Sliders */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">Customizable Teacher Rubric Weights</h3>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              Live Weighted Recalculation
            </span>
          </div>
          <button
            type="button"
            onClick={() => setWeights(DEFAULT_WEIGHTS)}
            className="text-xs font-semibold text-slate-500 hover:text-indigo-700"
          >
            Reset (50 / 30 / 20)
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <label htmlFor="slider-role">Role Alignment (%)</label>
              <span className="font-bold text-indigo-700">
                {normalizedWeights.roleAlignment}%
              </span>
            </div>
            <input
              id="slider-role"
              type="range"
              min={0}
              max={100}
              value={weights.roleAlignment}
              aria-valuetext={`${normalizedWeights.roleAlignment}%`}
              onChange={(e) =>
                setWeights((prev) => ({ ...prev, roleAlignment: Number(e.target.value) }))
              }
              className="mt-2 w-full accent-indigo-600"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <label htmlFor="slider-consistency">Consistency (%)</label>
              <span className="font-bold text-teal-700">
                {normalizedWeights.consistency}%
              </span>
            </div>
            <input
              id="slider-consistency"
              type="range"
              min={0}
              max={100}
              value={weights.consistency}
              aria-valuetext={`${normalizedWeights.consistency}%`}
              onChange={(e) =>
                setWeights((prev) => ({ ...prev, consistency: Number(e.target.value) }))
              }
              className="mt-2 w-full accent-teal-600"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <label htmlFor="slider-peer">Peer Pulse (%)</label>
              <span className="font-bold text-amber-700">
                {normalizedWeights.peerPulse}%
              </span>
            </div>
            <input
              id="slider-peer"
              type="range"
              min={0}
              max={100}
              value={weights.peerPulse}
              aria-valuetext={`${normalizedWeights.peerPulse}%`}
              onChange={(e) =>
                setWeights((prev) => ({ ...prev, peerPulse: Number(e.target.value) }))
              }
              className="mt-2 w-full accent-amber-500"
            />
          </div>
        </div>
      </section>

      {/* Slide-by-Slide Ownership Breakdown Grid */}
      {slideActivity?.slides && slideActivity.slides.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">
                Slide-by-Slide Ownership Breakdown ({slideActivity.slides.length} slides)
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              Extracted from {slideActivity.docType} structure &amp; edit history
            </span>
          </div>

          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {slideActivity.slides.map((slide) => {
              const roleStyle =
                slide.contributorRole !== 'Team' ? ROLE_STYLES[slide.contributorRole] : null;
              return (
                <div
                  key={slide.slideNumber}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    slide.status === 'Incomplete'
                      ? 'border-amber-300 bg-amber-50/40'
                      : slide.status === 'Off-Role'
                        ? 'border-rose-300 bg-rose-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                        Slide {slide.slideNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${slideStatusBadgeClass(
                          slide.status,
                        )}`}
                      >
                        {slide.status}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">{slide.title}</h4>
                    <p className="text-xs leading-relaxed text-slate-600">{slide.bodyText}</p>
                    {slide.statusNote && (
                      <p className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                        {slide.statusNote}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs">
                    <span className="font-semibold text-slate-800">{slide.contributorName}</span>
                    {roleStyle ? (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleStyle.badgeBg} ${roleStyle.badgeText} ${roleStyle.badgeBorder}`}
                      >
                        {slide.contributorRole}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500">Team</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Report Status / Empty Prompt */}
      {!report && !isGenerating && (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Award className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            Ready to Analyze Group Fairness
          </h3>
          <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-500">
            Click <strong>Generate Fair Grading Summary</strong> to evaluate manual check-ins, AI
            Proof Audits on uploaded files, peer ratings, and synced Google Slides edit percentages.
          </p>
          <button
            type="button"
            onClick={onGenerateReport}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Sparkles className="h-4 w-4" />
            Generate Fair Grading Summary
          </button>
        </section>
      )}

      {isGenerating && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-8 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-indigo-600" />
          <p className="mt-3 text-sm font-semibold text-indigo-950">
            Combining check-ins, audited uploads, Google Slides revision share, and peer ratings...
          </p>
        </section>
      )}

      {/* Generated AI Report */}
      {report && !isGenerating && (
        <>
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              report.source === 'gemini'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-indigo-200 bg-indigo-50 text-indigo-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <div>
                <p className="font-semibold">
                  {report.source === 'gemini'
                    ? 'Live Gemini AI Summary (gemini-4-hydrogen)'
                    : 'Simulated Fair-Grading Demo Summary'}
                </p>
                <p className="mt-0.5 text-xs opacity-90">{report.projectSummary}</p>
                {report.fallbackReason && (
                  <p className="mt-1 text-xs font-medium text-amber-800">
                    Note: {report.fallbackReason}
                  </p>
                )}
              </div>
            </div>
            <span className="text-xs font-medium opacity-75">
              Updated {formatTimestamp(report.generatedAt)}
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {report.cards.map((card) => {
              const style = ROLE_STYLES[card.role];
              const stats = studentStats.get(card.studentId);
              const weightedScore = computeWeightedScore(card);
              const override = overrides[card.studentId];
              const finalScore = override?.finalScore ?? weightedScore;
              const teacherComment = override?.comment ?? '';
              const isOverridden =
                override !== undefined &&
                (override.finalScore !== weightedScore || override.comment.trim() !== '');

              const isOfflineProtectionAlert =
                card.fairnessAlert?.toLowerCase().includes('offline') ||
                card.fairnessAlert?.toLowerCase().includes('photo') ||
                card.fairnessAlert?.toLowerCase().includes('physical');

              return (
                <article
                  key={card.studentId}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="space-y-4">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${style.avatarBg}`}
                        >
                          {getInitials(card.studentName)}
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-slate-900">{card.studentName}</h3>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                            >
                              {card.role}
                            </span>
                            {stats?.hasPhoto && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                                <Camera className="h-3 w-3" />
                                File Proof
                              </span>
                            )}
                            {stats && stats.verifiedAudits > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                <ShieldCheck className="h-3 w-3" />
                                Audited
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Weighted Score Pill */}
                      <div className="shrink-0 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-center">
                        <span className="block text-[10px] font-bold tracking-wide text-indigo-600 uppercase whitespace-nowrap">
                          Weighted Score
                        </span>
                        <span className="text-lg font-extrabold text-indigo-950">
                          {weightedScore}
                          <span className="text-xs font-semibold text-indigo-600">/100</span>
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          AI Base: {card.suggestedScore}
                        </span>
                      </div>
                    </div>

                    {/* Alignment, Consistency & Slides Share */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${alignmentBadgeClass(
                          card.roleAlignment,
                        )}`}
                      >
                        <TrendingUp className="h-3.5 w-3.5" />
                        Role Alignment: {card.roleAlignment}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${consistencyBadgeClass(
                          card.consistency,
                        )}`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {card.consistency}
                      </span>

                      {stats?.slidesPercent !== null && stats?.slidesPercent !== undefined && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                          <BarChart3 className="h-3.5 w-3.5" />
                          Slides: {stats.slidesPercent}% ({stats.slidesEdits} edits)
                        </span>
                      )}

                      {stats && (
                        <span className="text-xs text-slate-500">
                          {stats.logCount} {stats.logCount === 1 ? 'check-in' : 'check-ins'}
                          {stats.avgPeerRating !== null
                            ? ` • Peer Avg ${stats.avgPeerRating.toFixed(1)}/5`
                            : ''}
                        </span>
                      )}
                    </div>

                    {/* Concrete Contributions */}
                    <div>
                      <h4 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                        Evidence-Backed Contributions
                      </h4>
                      <ul className="mt-2 space-y-1.5">
                        {card.contributions.map((bullet, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Fairness Alert */}
                    {card.fairnessAlert && (
                      <div
                        className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                          isOfflineProtectionAlert
                            ? 'border-sky-200 bg-sky-50 text-sky-900'
                            : 'border-amber-300 bg-amber-50 text-amber-950'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {isOfflineProtectionAlert ? (
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <div>
                            <span className="font-bold">Fairness Alert: </span>
                            <span>{card.fairnessAlert}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Editable Teacher Override Box */}
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                        Teacher Final Grade &amp; Comment
                      </span>
                      {isOverridden && (
                        <button
                          type="button"
                          onClick={() => onResetOverride(card.studentId)}
                          className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset to Weighted ({weightedScore})
                        </button>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
                      <div className="w-full sm:w-28">
                        <label
                          htmlFor={`grade-${card.studentId}`}
                          className="block text-[11px] font-medium text-slate-500"
                        >
                          Final Score
                        </label>
                        <input
                          id={`grade-${card.studentId}`}
                          type="number"
                          min={0}
                          max={100}
                          value={finalScore}
                          onChange={(e) => {
                            const parsed = Number(e.target.value);
                            const clamped = Number.isNaN(parsed)
                              ? 0
                              : Math.max(0, Math.min(100, parsed));
                            onUpdateOverride(card.studentId, {
                              finalScore: clamped,
                              comment: teacherComment,
                            });
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                        />
                      </div>

                      <div className="flex-1">
                        <label
                          htmlFor={`comment-${card.studentId}`}
                          className="block text-[11px] font-medium text-slate-500"
                        >
                          Teacher Comment
                        </label>
                        <input
                          id={`comment-${card.studentId}`}
                          type="text"
                          value={teacherComment}
                          onChange={(e) =>
                            onUpdateOverride(card.studentId, {
                              finalScore,
                              comment: e.target.value,
                            })
                          }
                          placeholder="Add feedback or explain grade adjustment..."
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
