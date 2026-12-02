import { Link } from 'react-router-dom';
import { CalendarDays, GraduationCap, Stethoscope, UserX, Users } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { AsyncView, Badge, EmptyState, PageHeader, StatCard, fmtDateTime, statusTone } from '../../components/ui';

export default function AdminDashboard() {
  const { data, loading, error, reload } = useFetch(async () => {
    const [stats, logs] = await Promise.all([adminApi.stats(), adminApi.auditLogs({ limit: 6 })]);
    return { data: { stats: stats.data.stats, logs: logs.data.logs } };
  }, []);
  const s = data?.stats;

  return (
    <>
      <PageHeader title="Admin dashboard" subtitle="Accounts, assignments and recent activity." />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {s && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total users" value={s.users.total} icon={Users} />
              <StatCard label="Students" value={s.users.students} icon={GraduationCap} tone="sky" />
              <StatCard label="Doctors" value={s.users.doctors} icon={Stethoscope} tone="amber" />
              <StatCard label="Unassigned students" value={s.unassignedStudents} icon={UserX} tone="rose" hint={s.unassignedStudents ? 'Need a doctor' : 'All students have a doctor'} />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <section className="card p-5 lg:col-span-2">
                <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Recent activity</h2><Link to="/admin/security" className="text-sm font-semibold text-teal-700 hover:underline">Security dashboard</Link></div>
                {data.logs.length === 0 ? <EmptyState title="No activity yet" /> : (
                  <ul className="divide-y divide-slate-100">
                    {data.logs.map((l) => (
                      <li key={l._id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-900">{l.action.replaceAll('_', ' ').toLowerCase()}</div><div className="truncate text-xs text-slate-500">{l.userCode || l.userEmail || 'anonymous'} · {fmtDateTime(l.createdAt)}</div></div>
                        <Badge tone={statusTone(l.result)}>{l.result}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="card p-5">
                <h2 className="mb-3 font-bold">Appointments</h2>
                <div className="mb-4 flex items-center gap-3"><div className="rounded-lg bg-sky-50 p-3 text-sky-700"><CalendarDays className="h-5 w-5" /></div><div><div className="text-2xl font-bold text-slate-900">{s.appointments.upcoming}</div><div className="text-sm text-slate-500">upcoming</div></div></div>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between"><dt className="text-slate-500">Completed</dt><dd className="font-semibold">{s.appointments.completed}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Cancelled</dt><dd className="font-semibold">{s.appointments.cancelled}</dd></div>
                </dl>
              </section>
            </div>
          </>
        )}
      </AsyncView>
    </>
  );
}
