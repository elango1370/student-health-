import { Link } from 'react-router-dom';
import { CalendarDays, Pill, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useFetch from '../../hooks/useFetch';
import { appointmentApi, doctorApi, prescriptionApi } from '../../services/endpoints';
import { AsyncView, Badge, EmptyState, PageHeader, StatCard, fmtDateTime, statusTone } from '../../components/ui';

export default function DoctorDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(async () => {
    const [students, appts, rx] = await Promise.all([doctorApi.students(), appointmentApi.list(), prescriptionApi.list()]);
    return { data: { students: students.data.students, appointments: appts.data.appointments, prescriptions: rx.data.prescriptions } };
  }, []);

  const upcoming = (data?.appointments || []).filter((a) => a.status === 'scheduled' && new Date(a.date) > new Date()).slice(0, 5);

  return (
    <>
      <PageHeader title={user.name} subtitle={`Doctor ${user.doctorId || ''}`} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Assigned students" value={data.students.length} icon={Users} />
              <StatCard label="Upcoming appointments" value={upcoming.length} icon={CalendarDays} tone="sky" />
              <StatCard label="Prescriptions issued" value={data.prescriptions.length} icon={Pill} tone="amber" />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <section className="card p-5">
                <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Upcoming appointments</h2><Link to="/doctor/appointments" className="text-sm font-semibold text-teal-700 hover:underline">View all</Link></div>
                {upcoming.length === 0 ? <EmptyState icon={CalendarDays} title="No upcoming appointments" /> : (
                  <ul className="divide-y divide-slate-100">
                    {upcoming.map((a) => (
                      <li key={a._id} className="flex items-center justify-between gap-3 py-3">
                        <div><div className="text-sm font-semibold text-slate-900">{a.student?.name} <span className="font-normal text-slate-500">({a.student?.studentId})</span></div><div className="text-xs text-slate-500">{fmtDateTime(a.date)} · {a.reason}</div></div>
                        <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="card p-5">
                <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Your students</h2><Link to="/doctor/students" className="text-sm font-semibold text-teal-700 hover:underline">View all</Link></div>
                {data.students.length === 0 ? <EmptyState icon={Users} title="No students assigned" message="An administrator will assign students to you." /> : (
                  <ul className="divide-y divide-slate-100">
                    {data.students.slice(0, 5).map((s) => (
                      <li key={s.studentId} className="flex items-center justify-between gap-3 py-3">
                        <div><div className="text-sm font-semibold text-slate-900">{s.name}</div><div className="text-xs text-slate-500">{s.studentId} · {s.department || 'No department'}</div></div>
                        <Link to={`/doctor/students/${s.studentId}`} className="btn-secondary btn-sm">Open record</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </AsyncView>
    </>
  );
}
