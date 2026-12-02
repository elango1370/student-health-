import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { AsyncView, Badge, EmptyState, PageHeader, Table, fmtDateTime, statusTone } from '../../components/ui';

const ACTIONS = [
  'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT', 'REGISTER', 'VIEW_HEALTH_RECORD', 'UPDATE_HEALTH_RECORD', 'VIEW_PRESCRIPTION', 'ADD_PRESCRIPTION', 'VIEW_STUDENT',
  'ACCESS_DENIED', 'ROLE_VIOLATION', 'UNAUTHORIZED_API_REQUEST', 'SECURITY_ALERT', 'EMERGENCY_ACCESS_GRANTED', 'EMERGENCY_ACCESS_USED',
  'EMERGENCY_ACCESS_DENIED', 'EMERGENCY_ACCESS_REVOKED', 'TURNSTILE_FAILED', 'TURNSTILE_UNAVAILABLE', 'DEMO_SCENARIO_RUN',
];

export default function AuditLogs() {
  const [params] = useSearchParams();
  const [f, setF] = useState({ action: '', result: params.get('result') || '', role: '', hours: '168' });
  const [page, setPage] = useState(1);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setPage(1); };

  const { data, loading, error, reload } = useFetch(
    () => adminApi.securityEvents({ page, limit: 25, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '')) }),
    [f.action, f.result, f.role, f.hours, page]
  );
  const logs = data?.logs || [];

  return (
    <>
      <PageHeader title="Audit log" subtitle="Append-only record of security-relevant events. Passwords, tokens and medical content are never stored here." />
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <select className="input" aria-label="Action" value={f.action} onChange={set('action')}><option value="">All actions</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select>
        <select className="input" aria-label="Result" value={f.result} onChange={set('result')}><option value="">All results</option><option>SUCCESS</option><option>FAILURE</option><option>DENIED</option><option>ALERT</option></select>
        <select className="input" aria-label="Role" value={f.role} onChange={set('role')}><option value="">All roles</option><option value="student">student</option><option value="doctor">doctor</option><option value="admin">admin</option></select>
        <select className="input" aria-label="Period" value={f.hours} onChange={set('hours')}><option value="24">Last 24 hours</option><option value="168">Last 7 days</option></select>
      </div>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {logs.length === 0 ? <div className="card"><EmptyState icon={ClipboardList} title="No matching events" message="Try widening the filters." /></div> : (
          <>
            <Table headers={['Time', 'User', 'Role', 'Action', 'Target', 'Result', 'Address', 'Note']}>
              {logs.map((e) => (
                <tr key={e._id}>
                  <td className="td whitespace-nowrap">{fmtDateTime(e.createdAt)}</td>
                  <td className="td font-medium text-slate-900">{e.userCode || e.userEmail || 'anonymous'}</td>
                  <td className="td">{e.role || '-'}</td>
                  <td className="td whitespace-nowrap">{e.action.replaceAll('_', ' ').toLowerCase()}{e.severity && <> <Badge tone={statusTone(e.severity)}>{e.severity}</Badge></>}</td>
                  <td className="td">{e.targetId || e.resource || '-'}</td>
                  <td className="td"><Badge tone={statusTone(e.result)}>{e.result}</Badge></td>
                  <td className="td whitespace-nowrap">{e.ip || '-'}</td>
                  <td className="td text-xs text-slate-500">{e.details?.message || e.details?.reason || e.details?.section || (e.details?.rule ? `rule ${e.details.rule}` : '') || (e.details?.demo ? 'demo run' : '')}</td>
                </tr>
              ))}
            </Table>
            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <span>{data.total} events · page {data.page} of {data.pages}</span>
              <div className="flex gap-2">
                <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button className="btn-secondary btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            </div>
          </>
        )}
      </AsyncView>
    </>
  );
}
