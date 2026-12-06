'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Info, Loader2 } from 'lucide-react';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { requestServiceAccess } from '@/features/organization-onboarding/service-actions';
import { serviceMeta } from '@/lib/tenant/service-meta';
import {
  requiredServices,
  serviceLabels,
  workspaceServices,
  type WorkspaceService,
} from '@/lib/tenant/services';

type WorkspaceServicesFormProps = {
  enabledServices: WorkspaceService[];
  requestedServices: WorkspaceService[];
};

function sameServiceSet(a: WorkspaceService[], b: WorkspaceService[]) {
  const normA = [...new Set(requiredServices(a))].sort();
  const normB = [...new Set(requiredServices(b))].sort();
  return normA.length === normB.length && normA.every((item, idx) => item === normB[idx]);
}

export function WorkspaceServicesForm({
  enabledServices,
  requestedServices,
}: WorkspaceServicesFormProps) {
  const router = useRouter();
  const hasPendingServerRequest = requestedServices.length > 0;
  const initialSelected = hasPendingServerRequest ? requestedServices : enabledServices;

  const [selectedServices, setSelectedServices] = useState<WorkspaceService[]>(initialSelected);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const normalizedSelected = requiredServices(selectedServices) as WorkspaceService[];
  const attendanceIncludedByDependency =
    normalizedSelected.includes('PAYROLL') || normalizedSelected.includes('LEAVE');
  const matchesCurrentEnabled = sameServiceSet(normalizedSelected, enabledServices);
  const matchesCurrentPending =
    hasPendingServerRequest && sameServiceSet(normalizedSelected, requestedServices);
  const canSubmit = !matchesCurrentEnabled && !matchesCurrentPending && !submitting;

  const addedServices = normalizedSelected.filter(s => !enabledServices.includes(s));
  const removedServices = enabledServices.filter(s => !normalizedSelected.includes(s));

  function toggleService(service: WorkspaceService, checked: boolean) {
    if (service === 'HR') return;
    setError(null);
    setSuccessMessage(null);
    setSelectedServices(prev => {
      const next = checked
        ? [...new Set([...prev, service])]
        : prev.filter(item => item !== service);
      return requiredServices(next) as WorkspaceService[];
    });
  }

  async function handleConfirmSubmit() {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      for (const service of normalizedSelected) {
        formData.append('services', service);
      }
      const result = await requestServiceAccess(formData);
      if (!result.ok) {
        setError(result.error ?? 'Could not submit service change request.');
        return;
      }
      setConfirmOpen(false);
      setSuccessMessage('Service change request submitted for Platform Administrator review.');
      router.refresh();
    } catch {
      setError('Could not submit service change request. Please try again.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {hasPendingServerRequest && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">Pending approval</p>
            <p className="text-xs text-amber-800">
              Your latest service request ({requestedServices.map(s => serviceLabels[s]).join(', ')}) is awaiting Platform Administrator review. Current active services remain available until approved.
            </p>
          </div>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && !confirmOpen && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {workspaceServices.map(service => {
          const isHr = service === 'HR';
          const isAutoAttendance = service === 'ATTENDANCE' && attendanceIncludedByDependency;
          const isLocked = isHr || isAutoAttendance;
          const isSelected = normalizedSelected.includes(service);
          const isActive = enabledServices.includes(service);
          const isPendingServer = hasPendingServerRequest && requestedServices.includes(service);
          const isNewlyRequested = !isActive && isSelected;
          const isRemovalRequested = isActive && !isSelected;

          const { desc, Icon } = serviceMeta[service];

          let badgeLabel = 'Available';
          let badgeClass = 'bg-slate-100 text-slate-700';
          if (isHr) {
            badgeLabel = 'Required';
            badgeClass = 'bg-slate-200 text-slate-800';
          } else if (isPendingServer && !isActive) {
            badgeLabel = 'Pending approval';
            badgeClass = 'bg-amber-100 text-amber-900';
          } else if (isNewlyRequested) {
            badgeLabel = 'Requested';
            badgeClass = 'bg-sky-100 text-sky-900';
          } else if (isRemovalRequested) {
            badgeLabel = hasPendingServerRequest && !requestedServices.includes(service) ? 'Pending approval' : 'Requested';
            badgeClass = 'bg-amber-100 text-amber-900';
          } else if (isActive) {
            badgeLabel = 'Active';
            badgeClass = 'bg-emerald-100 text-emerald-900';
          }

          return (
            <label
              key={service}
              className={
                'flex items-start gap-3 rounded-xl border p-3.5 transition-colors ' +
                (isLocked ? 'cursor-default ' : 'cursor-pointer ') +
                (isSelected
                  ? 'border-[var(--tenant-primary,#282934)] bg-[var(--tenant-tint,rgba(40,41,52,0.04))]'
                  : 'border-slate-200 bg-white hover:border-slate-300')
              }
            >
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--tenant-primary, #282934)',
                        color: 'var(--tenant-primary-foreground, #ffffff)',
                      }
                    : { backgroundColor: '#f1f5f9', color: '#475569' }
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#282934]">
                      {serviceLabels[service]}
                    </span>
                    <span className={`wp-badge ${badgeClass}`}>{badgeLabel}</span>
                  </div>
                  <input
                    type="checkbox"
                    name="services"
                    value={service}
                    checked={isSelected}
                    disabled={isLocked || submitting}
                    onChange={event => toggleService(service, event.target.checked)}
                    aria-label={serviceLabels[service]}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--tenant-primary,#282934)]"
                  />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#626b66]">
                  {desc}
                  {isHr
                    ? ' (Core service, always active)'
                    : isAutoAttendance
                      ? ' (Included automatically with Payroll or Leave)'
                      : ''}
                </p>
              </div>
            </label>
          );
        })}
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-[#282934]">
        <Info className="h-4 w-4 shrink-0 text-[#626b66]" aria-hidden="true" />
        <span>
          Attendance Management is automatically included when Payroll or Leave Management is selected. Changes take effect after Platform Administrator approval.
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-xs text-[#626b66]">
          {matchesCurrentEnabled
            ? 'Select or deselect services above to request a change.'
            : matchesCurrentPending
              ? 'These exact changes are already pending Platform Administrator review.'
              : 'Review your requested changes and confirm to send for approval.'}
        </p>
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => {
            setError(null);
            setConfirmOpen(true);
          }}
          className="wp-button-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Submitting request...
            </>
          ) : (
            'Request service changes'
          )}
        </button>
      </div>

      <ConfirmationDialog
        isOpen={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        onConfirm={handleConfirmSubmit}
        title="Confirm service change request"
        description="Submit your updated workspace service selection to the WorkPulse Platform Administrator for approval."
        warning="Active services remain unchanged until the Platform Administrator reviews and approves this request."
        confirmLabel="Submit request"
        cancelLabel="Cancel"
        confirmVariant="primary"
        isLoading={submitting}
        error={error}
        details={[
          {
            label: 'Currently active',
            value: enabledServices.map(s => serviceLabels[s]).join(', '),
          },
          ...(addedServices.length
            ? [
                {
                  label: 'Services to add',
                  value: addedServices.map(s => serviceLabels[s]).join(', '),
                },
              ]
            : []),
          ...(removedServices.length
            ? [
                {
                  label: 'Services to remove',
                  value: removedServices.map(s => serviceLabels[s]).join(', '),
                },
              ]
            : []),
          {
            label: 'Requested configuration',
            value: normalizedSelected.map(s => serviceLabels[s]).join(', '),
          },
        ]}
      />
    </div>
  );
}
