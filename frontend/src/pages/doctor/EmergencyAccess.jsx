import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, KeyRound, Loader2 } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { doctorApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, EmptyState, Field, PageHeader, Table, fmtDateTime, statusTone } from '../../components/ui';

function minutesLeft(iso) {
  return Math.max(0, Math.ceil((new Date(iso) - Date.now()) / 60000));
}

export default function EmergencyAccess() {
  const toast = useToast();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ studentId: (params.get('student') || '').toUpperCase(), reason: '' });
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useFetch(() => doctorApi.emergencyGrants(), []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await doctorApi.requestEmergency({ studentId: form.studentId.trim(), reason: form.reason });
      toast.success(res.data.message);
      setForm({ studentId: '', reason: '' });
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const policy = data?.policy;
  return (
    <>
      <PageHeader title="Emergency access" subtitle="Break-glass access to a student who is not assigned to you." />
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <div className="font-bold">Use only in a genuine emergency</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Read-only, for one student, and it expires automatically{policy ? ` after ${policy.minutes} minutes` : ''}.</li>
            <li>A reason is required{policy ? `, and you are limited to ${policy.maxActive} active grants and ${policy.maxPerDay} per day` : ''}.</li>
            <li>Every request and every view is recorded, and administrators review each grant.</li>
          </ul>
        </div>
      </div>

      {policy && !policy.enabled ? (
        <div className="card"><EmptyState icon={KeyRound} title="Emergency access is disabled" message="An administrator has switched this feature off." /></div>
      ) : (
        <form onSubmit={submit} className="card mb-8 space-y-4 p-5">
          <h2 className="font-bold">Request emergency access</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Student ID"><input className="input" required maxLength={24} placeholder="e.g. STU002" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} /></Field>
            <div className="sm:col-span-2">
              <Field label="Reason" hint="Describe the situation (15 to 500 characters). Do not include medical details.">
                <textarea className="input" rows={3} required minLength={15} maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              </Field>
            </div>
          </div>
          <div className="flex justify-end"><button className="btn-danger" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Request emergency access</button></div>
        </form>
      )}

      <h2 className="mb-3 text-lg font-bold">Your emergency grants</h2>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data?.grants.length === 0 ? <div className="card"><EmptyState icon={KeyRound} title="No emergency access yet" message="Grants you request will be listed here with their expiry." /></div> : (
          <Table headers={['Student', 'Reason', 'Status', 'Expires', 'Views', 'Actions']}>
            {data?.grants.map((g) => (
              <tr key={g.id}>
                <td className="td font-medium text-slate-900">{g.studentName}<div className="text-xs font-normal text-slate-500">{g.studentId}</div></td>
                <td className="td max-w-xs">{g.reason}</td>
                <td className="td"><Badge tone={statusTone(g.status)}>{g.status}</Badge></td>
                <td className="td whitespace-nowrap">{g.status === 'ACTIVE' ? `in ${minutesLeft(g.expiresAt)} min` : fmtDateTime(g.expiresAt)}</td>
                <td className="td">{g.usedCount}</td>
                <td className="td">{g.status === 'ACTIVE' && <Link to={`/doctor/emergency/${g.studentId}`} className="btn-primary btn-sm">Open record</Link>}</td>
              </tr>
            ))}
          </Table>
        )}
      </AsyncView>
    </>
  );
}
