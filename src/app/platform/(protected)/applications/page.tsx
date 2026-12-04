import Link from 'next/link';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { requirePlatformAdministrator } from '@/features/platform-admin/session';
import { recentRegistrationActivity, registrationFingerprint } from '@/features/company-registration/security';

const filters = ['PENDING', 'APPROVED', 'REJECTED'] as const;
const label = (value: string) => value[0] + value.slice(1).toLowerCase();

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  await requirePlatformAdministrator();
  const params = await searchParams;
  const status = filters.find(value => value === params.status) ?? 'PENDING';
  const query = (typeof params.q === 'string' ? params.q : '').trim().slice(0, 150);
  const where: Prisma.WorkspaceApplicationWhereInput = {
    status, ...(query ? { registration: { OR: ['companyName', 'administratorName', 'email'].map(field => ({
      [field]: { contains: query, mode: 'insensitive' },
    })) } } : {}),
  };
  const total = await prisma.workspaceApplication.count({ where });
  const requested = Number(params.page);
  const pages = Math.max(1, Math.ceil(total / 30));
  const page = Number.isInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1;
  const applications = await prisma.workspaceApplication.findMany({ where,
    orderBy: [{ submittedAt: 'desc' }, { registrationId: 'asc' }], skip: (page - 1) * 30, take: 30,
    select: { registrationId: true, planTier: true, submittedAt: true,
      registration: { select: { companyName: true, administratorName: true, email: true } } },
  });
  const emailKeys = applications.map(item => registrationFingerprint(item.registration.email, 'email'));
  const [flagged, activity] = await recentRegistrationActivity(prisma, emailKeys);
  const indicators = new Map(flagged.map(item => [item.emailKey, item._count]));
  const href = (next: number) => '/platform/applications?' + new URLSearchParams({ status, q: query, page: String(next) });
  return <div className="space-y-5">
    <header><h1 className="text-2xl font-semibold">Organization applications</h1><p className="mt-1 text-sm">Review self-service workspace applications.</p></header>
    <details className="rounded-xl border bg-white p-3 text-sm"><summary className="cursor-pointer font-medium">Registration activity (last 7 days)</summary>
      {activity.length ? <ul className="mt-2 flex flex-wrap gap-3">{activity.map(item => <li key={item.category}>{item.category.toLowerCase().replaceAll('_', ' ')}: {item._count}</li>)}</ul>
        : <p className="mt-2 text-slate-600">No registration activity recorded.</p>}
    </details>
    <form className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Search organizations or administrators<input name="q" maxLength={150} defaultValue={query} className="rounded border p-2" /></label>
      <label className="grid gap-1 text-sm">Status<select name="status" defaultValue={status} className="rounded border p-2">
        {filters.map(value => <option key={value} value={value}>{label(value)}</option>)}
      </select></label>
      <button className="rounded bg-[#7a0000] px-4 py-2 text-sm text-white">Filter applications</button>
    </form>
    <div className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50"><tr>{['Organization', 'Administrator', 'Access', 'Submitted (UTC)', ''].map(heading => <th key={heading} className="p-3">{heading}</th>)}</tr></thead>
        <tbody>{applications.map(item => <tr key={item.registrationId} className="border-t">
          <th scope="row" className="p-3 font-medium">{item.registration.companyName}
            {indicators.has(registrationFingerprint(item.registration.email, 'email')) && <span className="mt-1 block text-xs text-amber-800">Suspicious activity recorded</span>}
          </th>
          <td className="p-3">{item.registration.administratorName}<br />{item.registration.email}</td>
          <td className="p-3">{item.planTier ? label(item.planTier) : 'Requested services'}</td>
          <td className="p-3">{item.submittedAt?.toISOString().slice(0, 10)}</td>
          <td className="p-3"><Link className="font-medium text-[#7a0000] underline" href={'/platform/applications/' + item.registrationId}>Review</Link></td>
        </tr>)}</tbody>
      </table>
      {!applications.length && <p className="p-4 text-sm text-slate-600">No {label(status).toLowerCase()} applications match this search.</p>}
    </div>
    {pages > 1 && <nav aria-label="Application pages" className="flex gap-4 text-sm">
      {page > 1 && <Link href={href(page - 1)}>Previous</Link>}<span>Page {page} of {pages}</span>{page < pages && <Link href={href(page + 1)}>Next</Link>}
    </nav>}
  </div>;
}
