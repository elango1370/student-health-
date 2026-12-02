import { ShieldCheck } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import { securityApi } from '../services/endpoints';
import { AsyncView } from './ui';

const STATE = {
  ACTIVE: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  INACTIVE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  DEGRADED: 'bg-amber-50 text-amber-800 ring-amber-600/20',
};

// Every row comes from /api/security/posture, which reports real configuration and runtime state.
// A control that is switched off, or running on test keys, is shown as such rather than hidden.
export default function SecurityStatusCard() {
  const { data, loading, error, reload } = useFetch(() => securityApi.posture(), []);
  return (
    <section className="card p-5" aria-label="Security status">
      <div className="mb-4 flex items-center gap-2">
        <div className="rounded-lg bg-teal-700 p-1.5 text-white"><ShieldCheck className="h-4 w-4" /></div>
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">Security status</h2>
      </div>
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <ul className="divide-y divide-slate-100">
            {data.items.map((i) => (
              <li key={i.key} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900">{i.label}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${STATE[i.state]}`}>{i.state}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{i.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </AsyncView>
    </section>
  );
}
