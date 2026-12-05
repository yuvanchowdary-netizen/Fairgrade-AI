import type { StudentRole } from '../types';

export interface RoleStyle {
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotColor: string;
  avatarBg: string;
}

export const ROLE_STYLES: Record<StudentRole, RoleStyle> = {
  'Project Manager': {
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-700',
    badgeBorder: 'border-indigo-200',
    dotColor: 'bg-indigo-500',
    avatarBg: 'bg-indigo-600',
  },
  Researcher: {
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    badgeBorder: 'border-emerald-200',
    dotColor: 'bg-emerald-500',
    avatarBg: 'bg-emerald-600',
  },
  'Slide Designer': {
    badgeBg: 'bg-violet-50',
    badgeText: 'text-violet-700',
    badgeBorder: 'border-violet-200',
    dotColor: 'bg-violet-500',
    avatarBg: 'bg-violet-600',
  },
  'Fact Finder': {
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-700',
    badgeBorder: 'border-sky-200',
    dotColor: 'bg-sky-500',
    avatarBg: 'bg-sky-600',
  },
  'Poster Artist': {
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-700',
    badgeBorder: 'border-rose-200',
    dotColor: 'bg-rose-500',
    avatarBg: 'bg-rose-600',
  },
  Presenter: {
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-200',
    dotColor: 'bg-amber-500',
    avatarBg: 'bg-amber-600',
  },
};

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
