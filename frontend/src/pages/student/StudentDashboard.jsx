import { Link } from 'react-router-dom';
import { CalendarDays, Droplets, Pill, ShieldAlert, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useFetch from '../../hooks/useFetch';
import { appointmentApi, studentApi } from '../../services/endpoints';
import { AsyncView, Badge, EmptyState, PageHeader, StatCard, fmtDateTime, statusTone } from '../../components/ui';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(async () => {
    const [record, appts] = await Promise.all([studentApi.healthRecord(user.studentId), appointmentApi.list()]);
    return { data: { record: record.data, appointments: appts.data.appointments } };
  }, [user.studentId]);

  const upcoming = (data?.appointments || []).filter((a) => a.status === 'scheduled' && new Date(a.date) > new Date()).slice(0, 4);
  const s = data?.record.student;

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} subtitle={`Student ID ${user.studentId}`} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Blood group" value={s.bloodGroup} icon={Droplets} tone="rose" />
              <StatCard label="Allergies" value={s.allergies.length} icon={ShieldAlert} tone="amber" />
              <StatCard label="Prescriptions" value={data.record.prescriptions.length} icon={Pill} tone="teal" />
              <StatCard label="Upcoming visits" value={upcoming.length} icon={CalendarDays} tone="sky" />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <section className="card p-5 lg:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-bold">Upcoming appointments</h2>
                  <Link to="/student/appointments" className="text-sm font-semibold text-teal-700 hover:underline">Manage</Link>
                </div>
                {upcoming.length === 0 ? (
                  <EmptyState icon={CalendarDays} title="Nothing scheduled" message="Book a visit with your doctor from the Appointments page." />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {upcoming.map((a) => (
                      <li key={a._id} className="flex items-center justify-between gap-3 py-3">
                        <div><div className="text-sm font-semibold text-slate-900">{a.reason}</div><div className="text-xs text-slate-500">{fmtDateTime(a.date)} · {a.doctor?.name}</div></div>
                        <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card p-5">
                <h2 className="mb-3 font-bold">Your doctor</h2>
                {s.assignedDoctor ? (
                  <div className="flex items-center gap-3">
                    <div className="rounded-full bg-teal-50 p-3 text-teal-700"><Stethoscope className="h-5 w-5" /></div>
                    <div><div className="font-semibold text-slate-900">{s.assignedDoctor.name}</div><div className="text-sm text-slate-500">{s.assignedDoctor.specialization}</div></div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No doctor has been assigned to you yet. An administrator will assign one.</p>
                )}
                <Link to="/student/health-record" className="btn-secondary mt-5 w-full">Open my health record</Link>
              </section>
            </div>
          </>
        )}
      </AsyncView>
    </>
  );
}
