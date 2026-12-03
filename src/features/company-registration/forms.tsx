'use client';

import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { registerCompanyAction, resendCompanyVerificationAction, verifyCompanyRegistrationAction } from './actions';
import { companyRegistrationForm, registrationPasswordChecks, type RegistrationState } from './schema';
import { deliverableEmail } from '@/lib/email/delivery-policy';
import styles from '@/app/request-demo/request-demo.module.css';
import { RegistrationChallenge } from './challenge';

function RegistrationPassword({ name = 'password', optional = false }: { name?: string; optional?: boolean }) {
  const [visible, setVisible] = useState(false);
  return <label>Password{optional ? ' (required in another browser)' : ''}
    <input name={name} type={visible ? 'text' : 'password'} autoComplete={optional ? 'current-password' : 'new-password'} minLength={14} maxLength={72} required={!optional} aria-describedby={optional ? 'cross-browser-help' : 'password-help'} />
    <button type="button" style={{ minHeight: 32, justifySelf: 'end', padding: '4px 10px', background: 'transparent', color: '#7a0000' }} aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? 'Hide password' : 'Show password'}</button>
  </label>;
}

export function CompanyRegistrationForm({ siteKey }: { siteKey?: string }) {
  const [state, action, pending] = useActionState(registerCompanyAction, {});
  const [fields, setFields] = useState({ companyName: '', administratorName: '', email: '', password: '', confirmation: '' });
  const [visible, setVisible] = useState(false);
  const [localErrors, setLocalErrors] = useState<RegistrationState['fields']>({});
  const [serverErrors, setServerErrors] = useState<RegistrationState | null>(null);
  const checks = registrationPasswordChecks(fields.password);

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
      error: error && <span id={`${name}-error`} className={styles.errorMessage} role="alert">{error}</span>,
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
    <label>Password<input {...password.input} type={visible ? 'text' : 'password'} autoComplete="new-password" maxLength={72}
      aria-describedby={['password-help', password.input['aria-describedby']].filter(Boolean).join(' ')} />{password.error}</label>
    <label>Confirm password<input {...confirmation.input} type={visible ? 'text' : 'password'} autoComplete="new-password" maxLength={72} />{confirmation.error}</label>
    <button type="button" aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? 'Hide passwords' : 'Show passwords'}</button>
    <ul id="password-help" aria-live="polite" className="text-sm">
      <li>{checks.length ? 'Met' : 'Required'} · At least 15 characters</li>
      <li>{checks.size && fields.password ? 'Met' : 'Required'} · At most 72 UTF-8 bytes</li>
      <li>{checks.unpredictable ? 'Met' : 'Required'} · Avoid repeated or predictable patterns</li>
      <li>{fields.confirmation && fields.password === fields.confirmation ? 'Met' : 'Required'} · Passwords match</li>
    </ul>
    <p className="text-sm text-[var(--wp-text-muted)]">Verify your email with a six-digit code to continue to onboarding.</p>
    <RegistrationChallenge siteKey={siteKey} action="signup" version={state} />
    <button disabled={pending} type="submit">{pending ? 'Sending verification…' : 'Create company workspace'}</button>
    {state.error && <p role="alert" className={styles.errorMessage}>{state.error}</p>}
    {state.email && <a href={'/register/verify#email=' + encodeURIComponent(state.email)}>Continue to verification or resend your code</a>}
  </form>;
}

export function CompanyVerificationForm({ siteKey }: { siteKey?: string }) {
  const [challengeVersion, setChallengeVersion] = useState(0);
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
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
    startTransition(() => {
      if (/^[A-Za-z0-9_-]{43}$/.test(legacy)) setToken(legacy);
      if (address) { setEmail(address); setRetryAt(Date.now() + 60000); setSeconds(60); }
    });
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setSeconds(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))), 1000);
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
    <RegistrationPassword name="registrationPassword" optional />
    <p id="cross-browser-help" className="text-xs text-[var(--wp-text-muted)]">On another device or browser, enter the password you chose when registering. This protects your workspace from registrations made by someone else.</p>
    <button disabled={pending || resending || (!token && digits.join('').length !== 6)} type="submit">{pending ? 'Verifying email…' : 'Verify Email'}</button>
    {state.error && <p role="alert" className={styles.errorMessage}>{state.error}</p>}
    <RegistrationChallenge siteKey={siteKey} action="resend" version={challengeVersion} />
    <button formAction={resendAction} formNoValidate disabled={pending || resending || seconds > 0 || !email} type="submit">{resending ? 'Sending…' : seconds > 0 ? `Resend Code in ${seconds}s` : 'Resend Code'}</button>
    {resend.error && <p role="alert" className={styles.errorMessage}>{resend.error}</p>}
    {resend.success && <p role="status" className="text-sm">A new code has been sent. Previous codes no longer work.</p>}
  </form>;
}
