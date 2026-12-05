import {
  Backpack,
  ClipboardList,
  FileSearch,
  GraduationCap,
  Megaphone,
  Microscope,
  Palette,
  Presentation,
  type LucideIcon,
} from 'lucide-react';
import type { AccountRole, StudentRole } from '../types';

export const PROJECT_ROLE_ICONS: Record<StudentRole, LucideIcon> = {
  'Project Manager': ClipboardList,
  Researcher: Microscope,
  'Slide Designer': Presentation,
  'Fact Finder': FileSearch,
  'Poster Artist': Palette,
  Presenter: Megaphone,
};

export const ACCOUNT_ROLE_ICONS: Record<AccountRole, LucideIcon> = {
  teacher: GraduationCap,
  student: Backpack,
};

interface ProjectRoleIconProps {
  role: StudentRole;
  className?: string;
}

export function ProjectRoleIcon({ role, className = 'h-4 w-4' }: ProjectRoleIconProps) {
  const Icon = PROJECT_ROLE_ICONS[role];
  return <Icon className={className} aria-hidden="true" />;
}

interface AccountRoleIconProps {
  role: AccountRole;
  className?: string;
}

export function AccountRoleIcon({ role, className = 'h-4 w-4' }: AccountRoleIconProps) {
  const Icon = ACCOUNT_ROLE_ICONS[role];
  return <Icon className={className} aria-hidden="true" />;
}
