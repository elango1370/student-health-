import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, GraduationCap, ShieldCheck, Stethoscope } from 'lucide-react';
import { homePathFor, useAuth } from '../context/AuthContext';

export const PORTALS = {
  student: { label: 'Student', icon: GraduationCap, blurb: 'View your own health record, prescriptions, vaccinations and appointments.' },
  doctor: { label: 'Doctor', icon: Stethoscope, blurb: 'Open the records of the students assigned to you and add medical entries.' },
  admin: { label: 'Administrator', icon: ShieldCheck, blurb: 'Manage accounts, doctor-student assignments and review system activity.' },
};

export default function LoginChooser() {
  const { user } = useAuth();
  if (user) return <Navigate to={homePathFor(user.role)} replace />;
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-3xl">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2 font-bold text-slate-900">
          <div className="rounded-lg bg-teal-700 p-1.5 text-white"><ShieldCheck className="h-5 w-5" /></div> Student Health
        </Link>
        <h1 className="text-center text-2xl font-bold">Choose your login</h1>
        <p className="mt-1 text-center text-sm text-slate-500">Each role signs in through its own portal.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {Object.entries(PORTALS).map(([key, { label, icon: Icon, blurb }]) => (
            <Link key={key} to={`/login/${key}`} className="card group flex flex-col p-5 transition hover:border-teal-600 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
              <div className="mb-3 inline-flex w-fit rounded-lg bg-teal-50 p-2.5 text-teal-700"><Icon className="h-6 w-6" /></div>
              <h2 className="font-bold">{label} login</h2>
              <p className="mt-1 flex-1 text-sm text-slate-500">{blurb}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">Continue <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-slate-500">New student? <Link to="/register" className="font-semibold text-teal-700 hover:underline">Create an account</Link></p>
      </div>
    </div>
  );
}
