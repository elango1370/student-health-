import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2, ShieldCheck } from 'lucide-react';
import { homePathFor, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../services/api';
import { Field } from '../components/ui';
import TurnstileWidget from '../components/TurnstileWidget';
import useAuthConfig from '../hooks/useAuthConfig';

const BLOOD_GROUPS = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const EMPTY = { name: '', email: '', password: '', confirm: '', dateOfBirth: '', gender: '', phone: '', department: '', bloodGroup: 'Unknown', allergies: '' };

export default function Register() {
  const { user, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const config = useAuthConfig();
  const [token, setToken] = useState('');
  const widget = useRef(null);
  const ts = config.turnstile;
  const needsCheck = !!ts?.enabled;

  if (user) return <Navigate to={homePathFor(user.role)} replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      const { confirm, allergies, ...rest } = form;
      const payload = { ...rest, allergies: allergies.split(',').map((a) => a.trim()).filter(Boolean) };
      Object.keys(payload).forEach((k) => payload[k] === '' && delete payload[k]);
      if (token) payload.turnstileToken = token;
      const u = await register(payload);
      toast.success(`Account created. Your student ID is ${u.studentId}.`);
      navigate(homePathFor(u.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
      widget.current?.reset(); // a Turnstile token works once; get a fresh one for the next attempt
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-2xl">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2 font-bold text-slate-900">
          <div className="rounded-lg bg-teal-700 p-1.5 text-white"><ShieldCheck className="h-5 w-5" /></div> Student Health
        </Link>
        <form onSubmit={submit} className="card space-y-4 p-6 shadow-sm">
          <div>
            <h1 className="text-xl font-bold">Create a student account</h1>
            <p className="text-sm text-slate-500">Doctor and admin accounts are created by an administrator.</p>
          </div>
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name"><input className="input" required maxLength={100} value={form.name} onChange={set('name')} /></Field>
            <Field label="Email"><input className="input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></Field>
            <Field label="Password" hint="At least 8 characters, with a letter and a number."><input className="input" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
            <Field label="Confirm password"><input className="input" type="password" required autoComplete="new-password" value={form.confirm} onChange={set('confirm')} /></Field>
            <Field label="Date of birth"><input className="input" type="date" max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
            <Field label="Gender">
              <select className="input" value={form.gender} onChange={set('gender')}>
                <option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option>
              </select>
            </Field>
            <Field label="Phone"><input className="input" type="tel" maxLength={30} value={form.phone} onChange={set('phone')} /></Field>
            <Field label="Department"><input className="input" maxLength={100} value={form.department} onChange={set('department')} /></Field>
            <Field label="Blood group">
              <select className="input" value={form.bloodGroup} onChange={set('bloodGroup')}>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
            </Field>
            <Field label="Allergies" hint="Separate with commas."><input className="input" placeholder="Penicillin, peanuts" value={form.allergies} onChange={set('allergies')} /></Field>
          </div>
          {config.error && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{config.error}</div>}
          {needsCheck && <TurnstileWidget ref={widget} siteKey={ts.siteKey} action="register" onToken={setToken} />}
          <button className="btn-primary w-full" disabled={busy || config.loading || !!config.error || (needsCheck && !token)}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Create account</button>
          <p className="text-center text-sm text-slate-500">Already registered? <Link to="/login" className="font-semibold text-teal-700 hover:underline">Log in</Link></p>
        </form>
      </div>
    </div>
  );
}
