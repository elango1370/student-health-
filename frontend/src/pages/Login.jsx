import { useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { homePathFor, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../services/api';
import { Field } from '../components/ui';
import TurnstileWidget from '../components/TurnstileWidget';
import useAuthConfig from '../hooks/useAuthConfig';
import { PORTALS } from './LoginChooser';

// One page, three portals: /login/student, /login/doctor, /login/admin.
// The chosen portal is sent to the API, which refuses a correct password used on the wrong portal.
export default function Login() {
  const { portal } = useParams();
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const config = useAuthConfig();
  const [token, setToken] = useState('');
  const widget = useRef(null);
  const ts = config.turnstile;
  const needsCheck = !!ts?.enabled;

  if (user) return <Navigate to={homePathFor(user.role)} replace />;
  const cfg = PORTALS[portal];
  if (!cfg) return <Navigate to="/login" replace />;
  const Icon = cfg.icon;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(portal, form.email, form.password, token);
      toast.success(`Welcome back, ${u.name}.`);
      const from = location.state?.from;
      navigate(from && from.startsWith(`/${u.role}`) ? from : homePathFor(u.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
      widget.current?.reset(); // a Turnstile token works once; get a fresh one for the next attempt
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <form onSubmit={submit} className="card space-y-4 p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-teal-700 p-2.5 text-white"><Icon className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-bold">{cfg.label} login</h1>
              <p className="text-sm text-slate-500">{cfg.blurb}</p>
            </div>
          </div>
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</div>}
          <Field label="Email">
            <input className="input" type="email" autoComplete="username" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Password">
            <input className="input" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          {config.error && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{config.error}</div>}
          {needsCheck && <TurnstileWidget ref={widget} siteKey={ts.siteKey} action="login" onToken={setToken} />}
          <button className="btn-primary w-full" disabled={busy || config.loading || !!config.error || (needsCheck && !token)}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Log in as {cfg.label.toLowerCase()}</button>
          {portal === 'student' && <p className="text-center text-sm text-slate-500">New student? <Link to="/register" className="font-semibold text-teal-700 hover:underline">Create an account</Link></p>}
          {portal === 'doctor' && <p className="text-center text-xs text-slate-500">Doctor accounts are created by an administrator.</p>}
          {portal === 'admin' && <p className="text-center text-xs text-slate-500">Administrator access is restricted and every sign-in is recorded.</p>}
        </form>
        <p className="mt-4 text-center text-sm text-slate-500">
          <Link to="/login" className="font-semibold text-teal-700 hover:underline">Choose a different login</Link> · <Link to="/" className="hover:underline">Home</Link>
        </p>
      </div>
    </div>
  );
}
