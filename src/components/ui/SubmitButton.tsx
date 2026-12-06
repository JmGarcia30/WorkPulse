'use client';

import { useFormStatus } from 'react-dom';

export function SubmitButton({
  idleLabel,
  pendingLabel,
  className = 'wp-button-primary',
  disabled = false,
}: {
  idleLabel: string;
  pendingLabel: string;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} aria-disabled={pending || disabled} className={className}>
      {pending ? pendingLabel : idleLabel}
    </button>
  );
}
