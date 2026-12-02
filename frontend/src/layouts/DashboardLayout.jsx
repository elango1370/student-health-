import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, CalendarDays, ClipboardList, GraduationCap, HeartPulse, LayoutDashboard, LogOut, Menu, Pill, Play, ShieldAlert, ShieldCheck, Stethoscope, Syringe, User, UserCheck, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const NAV = {
  student: [
    { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/student/profile', label: 'My Profile', icon: User },
    { to: '/student/health-record', label: 'My Health Record', icon: HeartPulse },
    { to: '/student/prescriptions', label: 'Prescriptions', icon: Pill },
    { to: '/student/vaccinations', label: 'Vaccinations', icon: Syringe },
    { to: '/student/appointments', label: 'Appointments', icon: CalendarDays },
  ],
  doctor: [
    { to: '/doctor', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/doctor/students', label: 'Assigned Students', icon: Users },
    { to: '/doctor/prescriptions', label: 'Prescriptions', icon: Pill },
    { to: '/doctor/emergency', label: 'Emergency Access', icon: AlertTriangle },
    { to: '/doctor/appointments', label: 'Appointments', icon: CalendarDays },
  ],
  admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/security', label: 'Security Dashboard', icon: ShieldAlert },
    { to: '/admin/audit', label: 'Audit Log', icon: ClipboardList },
    { to: '/admin/users', label: 'User Management', icon: Users },
    { to: '/admin/students', label: 'Student Management', icon: GraduationCap },
    { to: '/admin/doctors', label: 'Doctor Management', icon: Stethoscope },
    { to: '/admin/assignments', label: 'Doctor-Student Assignment', icon: UserCheck },
    { to: '/admin/overview', label: 'System Overview', icon: Activity },
    { to: '/admin/demo', label: 'Demo Mode', icon: Play },
  ],
};
const ROLE_LABEL = { student: 'Student', doctor: 'Doctor', admin: 'Administrator' };

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    toast.success('You have been logged out.');
    navigate('/login', { replace: true });
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-ink-900 text-slate-300">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="rounded-lg bg-teal-600 p-1.5 text-white"><ShieldCheck className="h-5 w-5" /></div>
        <div className="leading-tight">
          <div className="text-sm font-bold text-white">Student Health</div>
          <div className="text-xs text-slate-400">Record System</div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main">
        {NAV[user.role].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-teal-600/20 text-white ring-1 ring-teal-500/40' : 'hover:bg-white/5 hover:text-white'}`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 min-w-0">
          <div className="truncate text-sm font-semibold text-white">{user.name}</div>
          <div className="truncate text-xs text-slate-400">{ROLE_LABEL[user.role]}{user.studentId ? ` · ${user.studentId}` : ''}{user.doctorId ? ` · ${user.doctorId}` : ''}</div>
        </div>
        <button onClick={handleLogout} className="btn w-full bg-white/10 text-white hover:bg-white/20"><LogOut className="h-4 w-4" /> Log out</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 lg:block"><div className="fixed inset-y-0 w-64">{sidebar}</div></aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64">{sidebar}</div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen((o) => !o)} aria-label="Toggle navigation" className="rounded-lg p-1.5 hover:bg-slate-100">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <span className="font-bold text-slate-900">Student Health</span>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children || <Outlet />}</main>
      </div>
    </div>
  );
}
