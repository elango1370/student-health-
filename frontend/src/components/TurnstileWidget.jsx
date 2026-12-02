import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise = null;

// Loads Cloudflare's Turnstile script once for the whole app.
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not initialise')));
      s.onerror = () => {
        scriptPromise = null; // allow a retry on the next mount
        reject(new Error('Could not load the security check'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

/**
 * Cloudflare Turnstile widget. `onToken(token)` is called with the one-time token when the visitor passes, and with ''
 * when it expires or fails. Tokens are single use: call ref.current.reset() after every submit attempt.
 * `action` names the form (login / register); the server checks that the token was minted for that form.
 */
const TurnstileWidget = forwardRef(function TurnstileWidget({ siteKey, action, onToken }, ref) {
  const box = useRef(null);
  const widgetId = useRef(null);
  const latest = useRef(onToken);
  latest.current = onToken;
  const [status, setStatus] = useState('loading'); // loading | ready | error

  useImperativeHandle(ref, () => ({
    reset() {
      latest.current('');
      if (widgetId.current !== null && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }));

  useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !box.current) return;
        widgetId.current = turnstile.render(box.current, {
          sitekey: siteKey,
          action,
          theme: 'light',
          callback: (token) => latest.current(token),
          'expired-callback': () => latest.current(''),
          'timeout-callback': () => latest.current(''),
          'error-callback': () => {
            latest.current('');
            setStatus('error');
          },
        });
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('error'));
    return () => {
      cancelled = true;
      if (widgetId.current !== null && window.turnstile) {
        try { window.turnstile.remove(widgetId.current); } catch { /* already gone */ }
      }
      widgetId.current = null;
    };
  }, [siteKey, action]);

  return (
    <div>
      <div ref={box} className="min-h-[65px]" aria-label="Security check" />
      {status === 'loading' && <p className="text-xs text-slate-500">Loading security check...</p>}
      {status === 'error' && (
        <p role="alert" className="text-xs text-rose-700">
          The security check could not load. Check your connection, disable content blockers for this page, and reload.
        </p>
      )}
    </div>
  );
});

export default TurnstileWidget;
