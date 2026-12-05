import { useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  ClipboardCheck,
  Compass,
  DoorOpen,
  Minimize2,
} from 'lucide-react';
import type { AccountRole, TeacherRoomTab } from '../types';

export type DemoTourStep = 'classroom' | 'join-lobby' | 'student-checkin' | 'teacher-report';

interface DemoModeDockProps {
  accountRole: AccountRole;
  activeRoomCode: string | null;
  teacherTab: TeacherRoomTab;
  onJumpToStep: (step: DemoTourStep) => void;
}

const STEPS: {
  id: DemoTourStep;
  label: string;
  shortLabel: string;
  icon: typeof BookOpen;
}[] = [
  { id: 'classroom', label: '1. Teacher & Classroom', shortLabel: '1. Classroom', icon: BookOpen },
  { id: 'join-lobby', label: '2. Student Join Room', shortLabel: '2. Join Room', icon: DoorOpen },
  {
    id: 'student-checkin',
    label: '3. Student Check-In',
    shortLabel: '3. Check-In',
    icon: CheckSquare,
  },
  {
    id: 'teacher-report',
    label: '4. AI Grading Report',
    shortLabel: '4. Grading',
    icon: ClipboardCheck,
  },
];

export function DemoModeDock({
  accountRole,
  activeRoomCode,
  teacherTab,
  onJumpToStep,
}: DemoModeDockProps) {
  const [isMinimized, setIsMinimized] = useState(false);

  const activeStep: DemoTourStep =
    accountRole === 'teacher'
      ? activeRoomCode
        ? teacherTab === 'report'
          ? 'teacher-report'
          : 'classroom'
        : 'classroom'
      : activeRoomCode
        ? 'student-checkin'
        : 'join-lobby';

  if (isMinimized) {
    return (
      <div className="no-print fixed right-4 bottom-4 z-40">
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-indigo-600"
        >
          <Compass className="h-3.5 w-3.5 text-indigo-300" />
          <span>Demo Tour</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Hackathon Demo Navigator"
      className="no-print fixed inset-x-3 bottom-3 z-40 mx-auto max-w-3xl rounded-2xl border border-slate-700/90 bg-slate-900/95 p-2 text-white shadow-xl backdrop-blur sm:inset-x-4 sm:bottom-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 pl-1.5">
          <Compass className="h-4 w-4 text-indigo-400" />
          <span className="text-[11px] font-bold tracking-wide text-slate-200 uppercase">
            Pitch Flow
          </span>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-center gap-1">
          {STEPS.map((step) => {
            const Icon = step.icon;
            const isCurrent = activeStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onJumpToStep(step.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  isCurrent
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">{step.label}</span>
                <span className="md:hidden">{step.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsMinimized(true)}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          aria-label="Minimize demo tour bar"
          title="Minimize Demo Tour"
        >
          <Minimize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}
