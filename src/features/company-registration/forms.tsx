'use client';

import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import type { ComponentProps } from 'react';
import { passwordRequirements } from '@/lib/auth/password-policy';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { registerCompanyAction, resendCompanyVerificationAction, verifyCompanyRegistrationAction } from './actions';
import { companyRegistrationForm, type RegistrationState } from './schema';
import { deliverableEmail } from '@/lib/email/delivery-policy';
import styles from '@/app/request-demo/request-demo.module.css';
import { RegistrationChallenge } from './challenge';

function RegistrationPassword({ label, ...input }: ComponentProps<'input'> & { label: string }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return <div className={styles.passwordField}>
    <label htmlFor={input.name}>{label}</label>
    <div className={styles.passwordInput}>
      <input {...input} id={input.name} type={visible ? 'text' : 'password'} />
      <button type="button" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} onClick={() => setVisible(value => !value)}>
        <Icon size={19} aria-hidden="true" />
      </button>
    </div>
  </div>;
}

export function CompanyRegistrationForm({ siteKey }: { siteKey?: string }) {
  const [state, action, pending] = useActionState(registerCompanyAction, {});
  const [fields, setFields] = useState({ companyName: '', administratorName: '', email: '', password: '', confirmation: '' });
  const [localErrors, setLocalErrors] = useState<RegistrationState['fields']>({});
  const [serverErrors, setServerErrors] = useState<RegistrationState | null>(null);

  function field(name: keyof typeof fields) {
    const error = localErrors?.[name]?.[0] ?? (serverErrors === state ? undefined : state.fields?.[name]?.[0]);
    return {
      input: { name, value: fields[name], required: true, 'aria-invalid': !!error, 'aria-describedby': error ? `${name}-error` : undefined,
        onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
          setFields({ ...fields, [name]: event.target.value });
          setLocalErrors({ ...localErrors, [name]: undefined, ...(name === 'password' ? { confirmation: undefined } : {}) });
          setServerErrors(state);
        },
      },
      error: error && <span id={`${name}-error`} className={styles.fieldError} role="alert">{error}</span>,
    };
  }
  const company = field('companyName'), name = field('administratorName'), email = field('email');
  const password = field('password'), confirmation = field('confirmation');

  return <form action={action} noValidate className={styles.form} onSubmit={event => {
    const parsed = companyRegistrationForm.safeParse(fields);
    const errors: RegistrationState['fields'] = parsed.success ? {} : parsed.error.flatten().fieldErrors;
    if (!deliverableEmail.safeParse(fields.email.trim()).success && !errors.email) errors.email = ['Enter a real work email address.'];
    setLocalErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      event.preventDefault();
      const input = event.currentTarget.elements.namedItem(first);
      if (input instanceof HTMLElement) input.focus();
    }
  }}>
    <label>Company name<input {...company.input} autoComplete="organization" maxLength={150} />{company.error}</label>
    <label>Your name<input {...name.input} autoComplete="name" maxLength={100} />{name.error}</label>
    <label>Work email<input {...email.input} type="email" autoComplete="email" maxLength={254} />{email.error}</label>
    <div className={styles.passwordField}>
      <RegistrationPassword {...password.input} label="Password" autoComplete="new-password"
        aria-describedby={['password-help', password.input['aria-describedby']].filter(Boolean).join(' ')} />
      <p id="password-help" className="text-xs">{passwordRequirements}</p>
      {password.error}
    </div>
    <div className={styles.passwordField}>
      <RegistrationPassword {...confirmation.input} label="Confirm password" autoComplete="new-password" />
      {confirmation.error}
    </div>
    <p className="text-sm text-[var(--wp-text-muted)]">Verify your email with a six-digit code to continue to onboarding.</p>
    <RegistrationChallenge siteKey={siteKey} action="signup" version={state} />
    <button disabled={pending} type="submit">{pending ? 'Sending verification…' : 'Create company workspace'}</button>
    {state.error && <p role="alert" className={styles.errorMessage}>{state.error}</p>}
    {state.notice && <p role="status" className="text-sm">{state.notice}</p>}
    <Link className="text-sm font-semibold text-[#7a0000] underline"
      href={state.email ? '/register/verify#email=' + encodeURIComponent(state.email) + '&retryAt=' + String(state.retryAt ?? 0) : '/register/verify'}>
      Continue Verification
    </Link>
  </form>;
}

export function CompanyVerificationForm({ siteKey }: { siteKey?: string }) {
  const [challengeVersion, setChallengeVersion] = useState(0);
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [retryAt, setRetryAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [state, action, pending] = useActionState(verifyCompanyRegistrationAction, {});
  const [resend, resendAction, resending] = useActionState(async (previous: RegistrationState, form: FormData) => {
    const result = await resendCompanyVerificationAction(previous, form);
    setChallengeVersion(version => version + 1);
    if (result.retryAt) { setRetryAt(result.retryAt); setSeconds(Math.max(0, Math.ceil((result.retryAt - Date.now()) / 1000))); }
    if (result.success) { setDigits(Array(6).fill('')); setToken(''); }
    return result;
  }, {});

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const legacy = fragment.get('token') ?? '';
    const address = fragment.get('email') ?? '';
    const deadline = Math.min(Number(fragment.get('retryAt')) || 0, Date.now() + 60_000);
    startTransition(() => {
      if (/^[A-Za-z0-9_-]{43}$/.test(legacy)) setToken(legacy);
      if (address) setEmail(address);
      if (deadline > Date.now()) { setRetryAt(deadline); setSeconds(Math.ceil((deadline - Date.now()) / 1000)); }
    });
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  function enter(index: number, raw: string) {
    const value = raw.replace(/[^0-9]/g, '').slice(0, 6);
    setDigits(previous => {
      const next = [...previous];
      if (!value) next[index] = '';
      else for (let offset = 0; offset < value.length && index + offset < 6; offset++) next[index + offset] = value[offset];
      return next;
    });
    if (value) inputs.current[Math.min(5, index + value.length)]?.focus();
  }

  return <form action={action} className={styles.form}>
    <p className="text-sm">Check your email for a six-digit code. Codes expire after 10 minutes. Check your spam folder too.</p>
    <label>Work email<input name="email" type="email" autoComplete="email" maxLength={254} required={!token} value={email} onChange={event => setEmail(event.target.value)} /></label>
    {token ? <>
      <input type="hidden" name="token" value={token} />
      <p role="status">Your pending verification link is still supported. Verify below, or resend to switch to a six-digit code.</p>
    </> : <fieldset disabled={pending || resending}>
      <legend>Six-digit verification code</legend>
      <input type="hidden" name="code" value={digits.join('')} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
        {digits.map((digit, index) => <input key={index} ref={element => { inputs.current[index] = element; }} aria-label={'Verification digit ' + (index + 1)} type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} pattern="[0-9]*" maxLength={6} value={digit}
          style={{ width: '100%', minWidth: 0, padding: '12px 0', textAlign: 'center', fontSize: 24 }}
          onChange={event => enter(index, event.target.value)}
          onFocus={event => event.target.select()}
          onPaste={event => { event.preventDefault(); const pasted = event.clipboardData.getData('text').replace(/[^0-9]/g, ''); enter(pasted.length === 6 ? 0 : index, pasted); }}
          onKeyDown={event => {
            if (event.key === 'Backspace' && !digit && index > 0) { event.preventDefault(); enter(index - 1, ''); inputs.current[index - 1]?.focus(); }
            if (event.key === 'ArrowLeft' && index > 0) inputs.current[index - 1]?.focus();
            if (event.key === 'ArrowRight' && index < 5) inputs.current[index + 1]?.focus();
          }} />)}
      </div>
    </fieldset>}
    <RegistrationPassword label="Registration password" name="registrationPassword" autoComplete="current-password" aria-describedby="cross-browser-help" value={password} onChange={event => setPassword(event.target.value)} />
    <p id="cross-browser-help" className="text-xs text-[var(--wp-text-muted)]">Enter your registration password if you’re using a different browser or device.</p>
    <button disabled={pending || resending || (!token && digits.join('').length !== 6)} type="submit">{pending ? 'Verifying email…' : 'Verify Email'}</button>
    {state.error && <p role="alert" className={styles.errorMessage}>{state.error}</p>}
    <RegistrationChallenge siteKey={siteKey} action="resend" version={challengeVersion} />
    <button formAction={resendAction} formNoValidate disabled={pending || resending || seconds > 0 || !email} type="submit">{resending ? 'Sending…' : seconds > 0 ? `Resend Code in ${seconds}s` : 'Resend Code'}</button>
    {resend.error && <p role="alert" className={styles.errorMessage}>{resend.error}</p>}
    {resend.notice && <p role="status" className="text-sm">{resend.notice}</p>}
    {resend.success && <p role="status" className="text-sm">A new code has been sent. Previous codes no longer work.</p>}
  </form>;
}
