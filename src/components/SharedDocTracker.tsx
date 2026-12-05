import { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  buildSimulatedSlideActivity,
  extractGoogleFileId,
  fetchGoogleSlideEditHistory,
  parsePastedSlideActivity,
} from '../services/driveTrackerService';
import type { SlideActivitySummary, Student } from '../types';
import { formatTimestamp } from '../utils/dateFormat';

interface SharedDocTrackerProps {
  sharedDocUrl: string;
  slideActivity: SlideActivitySummary | null;
  oauthToken: string;
  students: Student[];
  defaultCollapsed?: boolean;
  onChangeDocUrl: (url: string) => void;
  onUpdateSlideActivity: (summary: SlideActivitySummary | null) => void;
}

const BAR_COLORS = [
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-amber-500',
  'bg-violet-600',
  'bg-sky-600',
  'bg-rose-500',
];

export function SharedDocTracker({
  sharedDocUrl,
  slideActivity,
  oauthToken,
  students,
  defaultCollapsed = false,
  onChangeDocUrl,
  onUpdateSlideActivity,
}: SharedDocTrackerProps) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);

  const parsedDoc = useMemo(() => extractGoogleFileId(sharedDocUrl), [sharedDocUrl]);

  const handleSyncLive = async () => {
    setStatusError(null);
    setIsSyncing(true);
    const res = await fetchGoogleSlideEditHistory({
      url: sharedDocUrl,
      oauthToken,
      students,
    });
    setIsSyncing(false);

    if (res.error) {
      setStatusError(res.error);
      return;
    }
    if (res.summary) {
      onUpdateSlideActivity(res.summary);
    }
  };

  const handleSimulateDemo = () => {
    setStatusError(null);
    const demo = buildSimulatedSlideActivity({
      url: sharedDocUrl,
      students,
    });
    if (!sharedDocUrl.trim()) {
      onChangeDocUrl(demo.docUrl);
    }
    onUpdateSlideActivity(demo);
    setShowPasteBox(false);
  };

  const handleApplyPasted = () => {
    setStatusError(null);
    const res = parsePastedSlideActivity({
      rawText: pasteInput,
      url: sharedDocUrl,
      students,
    });
    if (res.error) {
      setStatusError(res.error);
      return;
    }
    if (res.summary) {
      onUpdateSlideActivity(res.summary);
      setShowPasteBox(false);
      setPasteInput('');
    }
  };

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Connect Shared Google Slides / Doc
              </h2>
              {parsedDoc && (
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  {parsedDoc.docType} &bull; ID: {parsedDoc.fileId.slice(0, 12)}…
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {slideActivity
                ? `${slideActivity.totalRevisions} edits tracked across ${slideActivity.contributors.length} teammates`
                : 'Optional: link your group Google Slides or Doc to track edit history'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          aria-expanded={!isCollapsed}
        >
          <span>{isCollapsed ? 'Manage Slides' : 'Hide'}</span>
          {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>

      {!isCollapsed && (
        <div className="mt-4 space-y-4">
          {/* URL + Actions Row */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="url"
                value={sharedDocUrl}
                onChange={(e) => {
                  onChangeDocUrl(e.target.value);
                  setStatusError(null);
                }}
                placeholder="Paste Google Slides or Google Docs URL (https://docs.google.com/presentation/d/...)"
                aria-label="Shared Google Slides or Docs URL"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSyncLive}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {isSyncing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Syncing Drive…</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Sync Slide Edit History</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowPasteBox((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                <span>Simulate / Paste Slides Activity</span>
              </button>
            </div>
          </div>

          {statusError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              {statusError}
            </div>
          )}

          {/* Simulate or Paste Activity Drawer */}
          {showPasteBox && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Demo or Paste Slides Revision History
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Load instant demo edit history for your current team, or paste Drive revisions JSON / <code className="font-mono">Name: count</code> lines.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSimulateDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  Load Demo Slides Breakdown
                </button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  rows={2}
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  placeholder='Paste Drive JSON or lines like: Maya (4 days): 14, Liam (4 days): 19, Noah (3 days): 12, Chloe (1 day): 3'
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyPasted}
                  className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  Apply Pasted Data
                </button>
              </div>
            </div>
          )}

          {/* Edit Breakdown Chart */}
          {slideActivity && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <BarChart3 className="h-4 w-4 text-indigo-600" />
                    Per-Student {slideActivity.docType} Edit Breakdown
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs">
                    {slideActivity.totalRevisions} total revisions &bull; {slideActivity.activeDays}{' '}
                    active days
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 uppercase">
                    {slideActivity.source === 'drive-api'
                      ? 'Live Google Drive API'
                      : slideActivity.source === 'pasted'
                        ? 'Pasted Activity'
                        : 'Simulated Demo'}
                  </span>
                </div>

                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  {formatTimestamp(slideActivity.firstEdit)} &ndash;{' '}
                  {formatTimestamp(slideActivity.lastEdit)}
                </span>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {slideActivity.contributors.map((contributor, idx) => (
                  <div
                    key={contributor.email + contributor.name}
                    className="rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900">{contributor.name}</span>
                        <span className="ml-1.5 truncate text-[11px] text-slate-600">
                          {contributor.email}
                        </span>
                      </div>
                      <span className="shrink-0 font-bold text-indigo-700">
                        {contributor.editPercent}% ({contributor.editCount} edits)
                      </span>
                    </div>

                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          BAR_COLORS[idx % BAR_COLORS.length]
                        }`}
                        style={{ width: `${Math.max(4, contributor.editPercent)}%` }}
                      />
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                      <span>Active {contributor.activeDays} day(s)</span>
                      <span>Last edit: {formatTimestamp(contributor.lastEdit)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
