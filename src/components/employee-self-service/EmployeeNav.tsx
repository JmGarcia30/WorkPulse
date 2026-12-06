'use client';

import { workspaceRouteAllowed } from '@/lib/tenant/services';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Banknote,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  LayoutDashboard,
  LogOut,
  UserRound,
  ArrowLeft,
} from 'lucide-react';
import { isRouteActive, resolveTenantHref } from '@/lib/tenant/navigation';

export interface EmployeeNavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
}

const employeeNavLinks: EmployeeNavItem[] = [
  { href: '/employee', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/employee/attendance', label: 'Attendance', icon: Clock3 },
  { href: '/employee/leave', label: 'Leave', icon: CalendarDays },
  { href: '/employee/payroll', label: 'Payroll', icon: Banknote },
  { href: '/employee/employment', label: 'Employment', icon: BriefcaseBusiness },
  { href: '/employee/resignation', label: 'Resignation', icon: LogOut },
  { href: '/employee/profile', label: 'Profile', icon: UserRound },
];

export function EmployeeNav({ onNavigate, canReturnToHr = false, services }: { onNavigate?: () => void; canReturnToHr?: boolean; services?: string[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Employee navigation" className="space-y-1 pl-[26px] pr-3 py-2">
      {employeeNavLinks.filter(link => workspaceRouteAllowed(services, link.href)).map(({ href, label, icon: Icon }) => {
        const active = isRouteActive(href, pathname);
        return (
          <Link
            key={href}
            href={resolveTenantHref(href, pathname)}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={`group relative flex min-h-10 items-center gap-3.5 rounded-lg px-1.5 py-1 text-[13px] font-medium leading-normal transition-colors duration-150 text-[var(--tenant-primary-foreground,#ffffff)] ${active
              ? 'font-semibold opacity-100'
              : 'opacity-85 hover:opacity-100'
              }`}
          >
            {active ? (
              <span
                className="pointer-events-none absolute left-1 md:-left-[26px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full md:rounded-r-full"
                style={{ backgroundColor: 'var(--tenant-accent)' }}
                aria-hidden="true"
              />
            ) : (
              <span
                className="pointer-events-none absolute left-1 md:-left-[26px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full md:rounded-r-full bg-current opacity-0 group-hover:opacity-80 transition-opacity duration-150"
                aria-hidden="true"
              />
            )}
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] transition-colors duration-150 ${active
                ? ''
                : 'bg-transparent group-hover:bg-white/[0.08]'
                }`}
              style={active ? { backgroundColor: 'color-mix(in srgb, var(--tenant-accent) 22%, transparent)' } : undefined}
            >
              <Icon
                className="h-[17px] w-[17px] shrink-0 transition-colors duration-150"
                aria-hidden="true"
              />
            </span>
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
      {canReturnToHr && (
        <>
          <div className="wp-sidebar-divider -ml-[2px] mr-3 my-3" aria-hidden="true" />
          <Link
            href={resolveTenantHref('/dashboard', pathname)}
            onClick={onNavigate}
            className="group relative flex min-h-10 items-center gap-3.5 rounded-lg px-1.5 py-1 text-[13px] font-medium text-[var(--tenant-primary-foreground,#ffffff)] opacity-85 hover:opacity-100"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-transparent group-hover:bg-white/[0.08]">
              <ArrowLeft className="h-[17px] w-[17px] text-[#B4B5C0] group-hover:text-white" aria-hidden="true" />
            </span>
            <span>Back to HR Dashboard</span>
          </Link>
        </>
      )}
    </nav>
  );
}
