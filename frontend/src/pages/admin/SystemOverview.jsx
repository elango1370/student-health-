import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, FileText, LogIn, Pill, ShieldOff } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { AsyncView, PageHeader, StatCard } from '../../components/ui';

export default function SystemOverview() {
  const { data, loading, error, reload } = useFetch(() => adminApi.stats(), []);
  const s = data?.stats;
  return (
    <>
      <PageHeader title="System overview" subtitle="Basic system statistics (counts only, no medical content)." actions={<Link to="/admin/security" className="btn-primary">Open security dashboard</Link>} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {s && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="Health records" value={s.healthRecords} icon={FileText} />
            <StatCard label="Prescriptions" value={s.prescriptions} icon={Pill} tone="amber" />
            <StatCard label="Disabled accounts" value={s.users.disabled} icon={ShieldOff} tone="slate" />
            <StatCard label="Logins (24h)" value={s.last24h.logins} icon={LogIn} tone="sky" />
            <StatCard label="Failed logins (24h)" value={s.last24h.failedAttempts} icon={AlertTriangle} tone="rose" />
            <StatCard label="Denied requests (24h)" value={s.last24h.deniedRequests} icon={Activity} tone="amber" />
          </div>
        )}
      </AsyncView>
    </>
  );
}
