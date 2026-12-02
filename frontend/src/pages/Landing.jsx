import { Link, Navigate } from 'react-router-dom';
import { CalendarDays, HeartPulse, Lock, ShieldCheck, Stethoscope, UserCheck } from 'lucide-react';
import { homePathFor, useAuth } from '../context/AuthContext';

const FEATURES = [
  { icon: HeartPulse, title: 'Your record, in one place', text: 'Blood group, allergies, medical history, prescriptions and vaccinations, always up to date.' },
  { icon: Stethoscope, title: 'Care from your own doctor', text: 'Doctors see and update only the students assigned to them.' },
  { icon: CalendarDays, title: 'Book and track visits', text: 'Request appointments and check their status from any device.' },
  { icon: UserCheck, title: 'Managed by administrators', text: 'Admins create doctor accounts and decide who cares for whom.' },
];

export default function Landing() {
  const { user } = useAuth();
  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <div className="rounded-lg bg-teal-700 p-1.5 text-white"><ShieldCheck className="h-5 w-5" /></div>
          Student Health
        </div>
        <div className="flex items-center gap-2">
          <Link to="/login" className="btn-secondary">Log in</Link>
          <Link to="/register" className="btn-primary hidden sm:inline-flex">Register</Link>
        </div>
      </header>

      <section className="bg-ink-900">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 md:py-20">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">Health records that only the right people can open.</h1>
            <p className="mt-5 max-w-md text-lg text-slate-300">Students see their own record. Doctors see their assigned students. Every request is checked on the server.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn bg-teal-500 text-ink-950 hover:bg-teal-400">Create student account</Link>
              <Link to="/login" className="btn border border-white/25 text-white hover:bg-white/10">Log in</Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300">
              {['Bot-protected sign-in', 'Least-privilege access', 'Every access audited', 'Suspicious activity flagged'].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-teal-400" />{t}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10" aria-hidden="true">
            <div className="rounded-xl bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">Signed in as student</div>
                  <div className="font-bold text-slate-900">STU001</div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">Own record</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Blood group</div><div className="font-bold text-slate-900">O+</div></div>
                <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Next visit</div><div className="font-bold text-slate-900">In 3 days</div></div>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-500">
                <span className="flex items-center gap-2"><Lock className="h-4 w-4" /> STU002 record</span>
                <span className="font-semibold text-rose-600">403 Forbidden</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold">What you can do</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card p-5">
              <div className="mb-3 inline-flex rounded-lg bg-teal-50 p-2.5 text-teal-700"><Icon className="h-5 w-5" /></div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">Student Health Record System</footer>
    </div>
  );
}
