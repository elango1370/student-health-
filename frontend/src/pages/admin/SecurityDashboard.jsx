import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, CheckCircle2, GraduationCap, KeyRound, LogIn, RefreshCw, ShieldAlert, Stethoscope, Users } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, EmptyState, PageHeader, StatCard, Table, fmtDateTime, statusTone } from '../../components/ui';
import { EventsChart } from '../../components/charts';
import SecurityStatusCard from '../../components/SecurityStatusCard';

const who = (e) => e.userCode || e.userEmail || 'anonymous';
const pretty = (a) => a.replaceAll('_', ' ').toLowerCase();

function Section({ title, subtitle, action, children }) {
  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div><h2 className="text-lg font-bold">{title}</h2>{subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function SecurityDashboard() {
  const toast = useToast();
  const [hours, setHours] = useState(24);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useFetch(async () => {
    const [summary, alerts, failed, denied, access, grants] = await Promise.all([
      adminApi.securitySummary(hours),
      adminApi.securityAlerts(hours),
      adminApi.failedLogins(hours),
      adminApi.securityEvents({ result: 'DENIED', hours, limit: 10 }),
      adminApi.securityEvents({ group: 'access', hours, limit: 10 }),
      adminApi.emergencyGrants(),
    ]);
    return { data: { summary: summary.data, alerts: alerts.data.alerts, failed: failed.data, denied: denied.data.logs, access: access.data.logs, grants: grants.data.grants } };
  }, [hours]);

  const revoke = async (g) => {
    setBusyId(g.id);
    try {
      await adminApi.revokeEmergency(g.id);
      toast.success(`Emergency access for ${g.studentId} revoked.`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const t = data?.summary.totals;
  const range = hours === 24 ? 'last 24 hours' : 'last 7 days';

  return (
    <>
      <PageHeader
        title="Security dashboard"
        subtitle={`Authentication, access decisions and detected threats for the ${range}.`}
        actions={
          <>
            <select className="input w-40" aria-label="Time range" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              <option value={24}>Last 24 hours</option><option value={168}>Last 7 days</option>
            </select>
            <button className="btn-secondary" onClick={reload}><RefreshCw className="h-4 w-4" /> Refresh</button>
          </>
        }
      />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total users" value={t.totalUsers} icon={Users} tone="slate" />
              <StatCard label="Active students" value={t.activeStudents} icon={GraduationCap} tone="sky" />
              <StatCard label="Active doctors" value={t.activeDoctors} icon={Stethoscope} tone="teal" />
              <StatCard label="Emergency access active" value={t.activeEmergencyAccess} icon={KeyRound} tone="amber" />
              <StatCard label="Successful logins" value={t.successfulLogins} icon={LogIn} tone="teal" />
              <StatCard label="Failed logins" value={t.failedLogins} icon={AlertTriangle} tone="amber" />
              <StatCard label="Denied requests" value={t.deniedRequests} icon={ShieldAlert} tone="rose" />
              <StatCard label="Suspicious activity" value={t.suspiciousActivity} icon={Activity} tone={t.suspiciousActivity ? 'rose' : 'slate'} hint={t.suspiciousActivity ? 'Alerts raised' : 'None detected'} />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <section className="card p-5 lg:col-span-2">
                <h2 className="mb-1 font-bold">Activity over time</h2>
                <p className="mb-3 text-sm text-slate-500">Logins and refused requests per {data.summary.bucket}.</p>
                <EventsChart series={data.summary.series} bucket={data.summary.bucket} />
              </section>
              <SecurityStatusCard />
            </div>

            <Section title="Suspicious activity" subtitle={`Rule-based alerts: ${data.summary.rules.failedLoginThreshold}+ failed logins, ${data.summary.rules.deniedThreshold}+ denials, ${data.summary.rules.probeDistinctTargets}+ different students probed, all within ${data.summary.rules.windowMinutes} minutes; ${data.summary.rules.bulkViewThreshold}+ record views in ${data.summary.rules.bulkWindowMinutes} minutes.`}>
              {data.alerts.length === 0 ? (
                <div className="card"><EmptyState icon={CheckCircle2} title="No suspicious activity detected" message="Security alerts appear here the moment a detection rule fires." /></div>
              ) : (
                <div className="space-y-3">
                  {data.alerts.slice(0, 8).map((a) => (
                    <div key={a._id} className={`card flex flex-wrap items-start gap-3 border-l-4 p-4 ${a.severity === 'HIGH' || a.severity === 'CRITICAL' ? 'border-l-rose-600' : 'border-l-amber-500'}`}>
                      <Badge tone={statusTone(a.severity)}>{a.severity}</Badge>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">SECURITY ALERT: {a.details?.message}</div>
                        <div className="text-sm text-slate-600">User: <span className="font-semibold">{a.userCode || a.userEmail || a.details?.subject}</span>{a.role ? ` (${a.role})` : ''} · Rule {a.details?.rule} · {a.details?.count} events in {a.details?.windowMinutes} min{a.details?.demo ? ' · demo run' : ''}</div>
                      </div>
                      <div className="text-xs text-slate-500">{fmtDateTime(a.createdAt)}</div>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Failed login attempts" subtitle={`One row per e-mail. "Suspicious" means ${data.failed.threshold}+ failures within ${data.failed.windowMinutes} minutes.`}>
              {data.failed.accounts.length === 0 ? <div className="card"><EmptyState title="No failed logins" message="Failed sign-in attempts will be listed here." /></div> : (
                <Table headers={['E-mail', 'Attempts', `Last ${data.failed.windowMinutes} min`, 'Addresses', 'Last attempt', 'Status']}>
                  {data.failed.accounts.map((r) => (
                    <tr key={r.email}>
                      <td className="td font-medium text-slate-900">{r.email}</td>
                      <td className="td">{r.attempts}</td>
                      <td className="td">{r.recentAttempts}</td>
                      <td className="td">{r.distinctIps}</td>
                      <td className="td whitespace-nowrap">{fmtDateTime(r.lastAttempt)}</td>
                      <td className="td"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
                    </tr>
                  ))}
                </Table>
              )}
            </Section>

            <Section title="Denied requests" subtitle="Requests the system refused. No medical content is stored here." action={<Link to="/admin/audit?result=DENIED" className="text-sm font-semibold text-teal-700 hover:underline">See all</Link>}>
              {data.denied.length === 0 ? <div className="card"><EmptyState title="Nothing was denied" /></div> : (
                <Table headers={['Time', 'User', 'Role', 'Attempted action', 'Target', 'Address']}>
                  {data.denied.map((e) => (
                    <tr key={e._id}>
                      <td className="td whitespace-nowrap">{fmtDateTime(e.createdAt)}</td>
                      <td className="td font-medium text-slate-900">{who(e)}</td>
                      <td className="td">{e.role || '-'}</td>
                      <td className="td">{pretty(e.action)}</td>
                      <td className="td">{e.targetId || e.resource || '-'}</td>
                      <td className="td whitespace-nowrap">{e.ip || '-'}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Section>

            <Section title="Recent access events" subtitle="Who viewed or changed records." action={<Link to="/admin/audit" className="text-sm font-semibold text-teal-700 hover:underline">Full audit log</Link>}>
              {data.access.length === 0 ? <div className="card"><EmptyState title="No access events yet" /></div> : (
                <Table headers={['Time', 'User', 'Role', 'Action', 'Target', 'Result']}>
                  {data.access.map((e) => (
                    <tr key={e._id}>
                      <td className="td whitespace-nowrap">{fmtDateTime(e.createdAt)}</td>
                      <td className="td font-medium text-slate-900">{who(e)}</td>
                      <td className="td">{e.role || '-'}</td>
                      <td className="td">{pretty(e.action)}</td>
                      <td className="td">{e.targetId || '-'}</td>
                      <td className="td"><Badge tone={statusTone(e.result)}>{e.result}</Badge></td>
                    </tr>
                  ))}
                </Table>
              )}
            </Section>

            <Section title="Emergency access (break-glass)" subtitle="Time-limited, read-only grants for unassigned students. Review the reason and revoke if it looks wrong.">
              {data.grants.length === 0 ? <div className="card"><EmptyState title="No emergency access requests" /></div> : (
                <Table headers={['Doctor', 'Student', 'Reason', 'Status', 'Expires', 'Views', 'Actions']}>
                  {data.grants.slice(0, 10).map((g) => (
                    <tr key={g.id}>
                      <td className="td font-medium text-slate-900">{g.doctorName}<div className="text-xs font-normal text-slate-500">{g.doctorId}</div></td>
                      <td className="td">{g.studentName}<div className="text-xs text-slate-500">{g.studentId}</div></td>
                      <td className="td max-w-xs">{g.reason}</td>
                      <td className="td"><Badge tone={statusTone(g.status)}>{g.status}</Badge></td>
                      <td className="td whitespace-nowrap">{fmtDateTime(g.expiresAt)}</td>
                      <td className="td">{g.usedCount}</td>
                      <td className="td">{g.status === 'ACTIVE' && <button className="btn-danger btn-sm" disabled={busyId === g.id} onClick={() => revoke(g)}>Revoke</button>}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Section>
          </>
        )}
      </AsyncView>
    </>
  );
}
