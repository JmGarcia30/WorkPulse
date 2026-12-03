'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

type TurnstileApi = {
  render(element: HTMLElement, options: {
    sitekey: string; action: string; size: 'flexible'; 'response-field': false;
    callback(token: string): void; 'expired-callback'(): void; 'error-callback'(): void;
  }): string;
  remove(id: string): void;
  reset(id: string): void;
};
const turnstile = () => (window as Window & { turnstile?: TurnstileApi }).turnstile;

export function RegistrationChallenge({ siteKey, action, version }: {
  siteKey?: string; action: 'signup' | 'resend'; version: object | number;
}) {
  const element = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [token, setToken] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const widget = turnstile();
    const container = element.current;
    if (!loaded || !siteKey || !widget || !container) return;
    const widgetId = widget.render(container, {
      sitekey: siteKey, action, size: 'flexible', 'response-field': false,
      callback: value => { setToken(value); setFailed(false); },
      'expired-callback': () => setToken(''),
      'error-callback': () => { setToken(''); setFailed(true); },
    });
    id.current = widgetId;
    return () => { widget.remove(widgetId); id.current = null; };
  }, [siteKey, action, loaded]);

  useEffect(() => {
    if (!version || id.current === null) return;
    const widgetId = id.current;
    const frame = requestAnimationFrame(() => {
      setToken('');
      turnstile()?.reset(widgetId);
    });
    return () => cancelAnimationFrame(frame);
  }, [version]);

  if (!siteKey) return <p className="text-sm" role="status">The registration security check is temporarily unavailable.</p>;
  return <div>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setLoaded(true)} onError={() => setFailed(true)} />
    <div ref={element} aria-label={action === 'resend' ? 'Security check for resending a code' : 'Registration security check'} />
    <input type="hidden" name="turnstileToken" value={token} />
    {failed && <p className="text-sm" role="alert">The security check could not load. Refresh the page to try again.</p>}
  </div>;
}
