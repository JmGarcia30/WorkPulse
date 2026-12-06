'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Menu, X, LogOut } from 'lucide-react';
import { Role } from '@prisma/client';
import { DashboardSidebarNav } from './DashboardSidebarNav';
import { DialogFrame } from '@/components/ui/DialogFrame';
import { HeaderNotificationPopover, type HeaderNotification } from './HeaderNotificationPopover';
import { DashboardProfileLink } from './DashboardProfileLink';
import { logoutAction } from '@/lib/auth/actions';
import { resolveTenantHref, stripTenantPrefix } from '@/lib/tenant/navigation';

export function DashboardHeader({ orgName, orgSlug, role, services, hrNotifications = [] }: { orgName: string; orgSlug?: string; role: Role; services?: string[]; hrNotifications?: HeaderNotification[] }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const labelMap: Record<string, string> = {
    hiring: 'Hiring',
    pipeline: 'Pipeline',
    jobs: 'Job openings',
    applicants: 'Applicants',
    interviews: 'Interviews',
    assessments: 'Assessments',
    offers: 'Offers',
    onboarding: 'Onboarding',
    employees: 'Employees',
    attendance: 'Attendance',
    schedules: 'Work schedules',
    leave: 'Leave',
    balances: 'Leave balances',
    settings: 'Settings',
    payroll: 'Payroll',
    payslips: 'Payslips',
    analytics: 'Analytics',
    organization: 'Organization settings',
    new: 'Create',
    edit: 'Edit',
  };

  const normalizedPath = stripTenantPrefix(pathname);
  const segments = normalizedPath.split('/').filter(Boolean).slice(1);
  const breadcrumbs = [
    { label: 'Dashboard', href: resolveTenantHref('/dashboard', pathname) },
    ...segments.map((segment, index) => {
      const canonical = `/dashboard/${segments.slice(0, index + 1).join('/')}`;
      const destination = canonical === '/dashboard/hiring' ? '/dashboard/hiring/pipeline' : canonical;
      return {
        label: labelMap[segment] ?? 'Details',
        href: resolveTenantHref(destination, pathname),
      };
    }),
  ];

  return (
    <>
      <header className="shrink-0 sticky top-0 z-20 flex h-16 items-center justify-between gap-3 bg-transparent px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border md:hidden"
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            aria-haspopup="dialog"
          >
            <Menu className="h-5 w-5" />
          </button>
          <nav aria-label="Breadcrumb" className="min-w-0 text-sm">
            <ol className="flex items-center gap-2">
              {breadcrumbs.map((crumb, index) => (
                <li key={`${index}:${crumb.href}`} className="flex min-w-0 items-center gap-2">
                  {index > 0 ? (
                    <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--wp-text-muted)] sm:block" aria-hidden="true" />
                  ) : null}
                  {index === breadcrumbs.length - 1 ? (
                    <span aria-current="page" className="truncate font-semibold">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link
                      href={crumb.href}
                      className="hidden text-[var(--wp-text-muted)] hover:text-[var(--tenant-primary)] sm:block"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          {(role === Role.HR_ADMIN || role === Role.ORGANIZATION_ADMIN) && <HeaderNotificationPopover audience="hr" notifications={hrNotifications} />}
          <span className="max-w-36 truncate text-sm text-[var(--wp-text-muted)] sm:max-w-64">{orgName}</span>
        </div>
      </header>
      {mobileOpen ? (
        <DialogFrame label="WorkPulse navigation" onClose={() => setMobileOpen(false)} className="wp-mobile-nav">
          <div
            className="flex min-h-full flex-col selection:bg-[#ECECEA] selection:text-[#282934]"
            style={{ backgroundColor: 'var(--tenant-primary, #282934)', color: 'var(--tenant-primary-foreground, #ffffff)' }}
          >
            <div className="flex min-h-16 items-center justify-between gap-3 border-b border-white/10 px-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" style={{ color: 'var(--tenant-primary-foreground, #ffffff)' }}>{orgName}</p>
                <p className="text-xs font-semibold opacity-80" style={{ color: 'var(--tenant-primary-foreground, #ffffff)' }}>WorkPulse HR</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                style={{ color: 'var(--tenant-primary-foreground, #ffffff)' }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/20 opacity-80 hover:opacity-100 hover:bg-white/10"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <DashboardSidebarNav orgSlug={orgSlug} role={role} services={services} onNavigate={() => setMobileOpen(false)} />
            </div>
            {(role === Role.HR_ADMIN || role === Role.ORGANIZATION_ADMIN) && (
              <div className="border-t border-white/10 px-4 py-2">
                <DashboardProfileLink onNavigate={() => setMobileOpen(false)} />
              </div>
            )}
            <form action={logoutAction} className="border-t border-white/10 p-4">
              <button type="submit" className="wp-button-secondary w-full border-white/20 bg-transparent text-[#B4B5C0] hover:text-white hover:bg-white/10">
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </form>
          </div>
        </DialogFrame>
      ) : null}
    </>
  );
}
