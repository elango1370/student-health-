import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Info, Loader2, Play, XCircle } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, PageHeader, fmtDateTime } from '../../components/ui';

const ACTUAL_STYLE = {
  ALLOWED: 'bg-emerald-600 text-white',
  DENIED: 'bg-rose-600 text-white',
  ALERT: 'bg-amber-500 text-white',
  'NO ALERT': 'bg-slate-500 text-white',
};

function ResultPanel({ r }) {
  return (
    <div className={`mt-4 rounded-lg border p-4 ${r.passed ? 'border-emerald-200 bg-emerald-50/50' : 'border-rose-200 bg-rose-50/50'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-md px-3 py-1 text-sm font-extrabold tracking-wide ${ACTUAL_STYLE[r.actual]}`}>{r.actual}</span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold">
          {r.passed ? <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Matches the expected outcome</> : <><XCircle className="h-4 w-4 text-rose-600" /> Does NOT match the expected outcome</>}
        </span>
        <span className="text-sm text-slate-500">HTTP {r.httpStatus}</span>
      </div>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-xs font-medium text-slate-500">Stopped by</dt><dd className="text-slate-900">{r.stoppedBy}</dd></div>
        <div><dt className="text-xs font-medium text-slate-500">Server said</dt><dd className="text-slate-900">{r.note || '-'}</dd></div>
      </dl>
      {r.audit ? (
        <div className="mt-3 rounded-md bg-white p-3 text-xs ring-1 ring-slate-200">
          <div className="mb-1 font-semibold text-slate-700">Audit record created</div>
          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-3">
            <span>User: <b>{r.audit.userCode || '-'}</b> ({r.audit.role || 'anonymous'})</span>
            <span>Action: <b>{r.audit.action}</b></span>
            <span>Target: <b>{r.audit.targetId || '-'}</b></span>
            <span>Result: <b>{r.audit.result}</b>{r.audit.severity ? ` · ${r.audit.severity}` : ''}</span>
            <span className="sm:col-span-2">Time: <b>{fmtDateTime(r.audit.at)}</b></span>
          </div>
        </div>
      ) : <p className="mt-3 text-xs text-slate-500">No audit record found for this run.</p>}
    </div>
  );
}

export default function DemoMode() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => adminApi.demoScenarios(), []);
  const [results, setResults] = useState({});
  const [running, setRunning] = useState(null); // scenario id | 'all'
  const [actors, setActors] = useState(null);

  const run = async (scenario) => {
    setRunning(scenario);
    try {
      const res = await adminApi.runDemo(scenario);
      setActors(res.data.actors);
      setResults((prev) => ({ ...prev, ...Object.fromEntries(res.data.results.map((r) => [r.id, r])) }));
      if (scenario === 'all') {
        const ok = res.data.results.filter((r) => r.passed).length;
        toast[ok === res.data.results.length ? 'success' : 'error'](`${ok} of ${res.data.results.length} scenarios matched their expected outcome.`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRunning(null);
    }
  };

  // 404 = the server was started without DEMO_MODE_ENABLED=true
  if (error?.status === 404) {
    return (
      <>
        <PageHeader title="Security demonstration" subtitle="Replay access scenarios live for a presentation." />
        <div className="card p-6">
          <div className="flex items-start gap-3"><Info className="mt-0.5 h-5 w-5 text-slate-400" />
            <div className="text-sm text-slate-600">
              <p className="font-semibold text-slate-900">Demo mode is switched off on this server.</p>
              <p className="mt-1">It is off by default because it lets an administrator act as the seeded demo accounts. To use it, set <code className="rounded bg-slate-100 px-1">DEMO_MODE_ENABLED=true</code> in <code className="rounded bg-slate-100 px-1">backend/.env</code>, run <code className="rounded bg-slate-100 px-1">npm run seed</code> and restart the API. Turn it off again afterwards.</p>
            </div>
          </div>
        </div>
      </>
    );
  }

  const passedCount = Object.values(results).filter((r) => r.passed).length;
  const ran = Object.keys(results).length;

  return (
    <>
      <PageHeader
        title="Security demonstration"
        subtitle="Replay each access scenario against the real API and watch it get allowed, denied or alerted."
        actions={<button className="btn-primary" disabled={!!running} onClick={() => run('all')}>{running === 'all' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run all scenarios</button>}
      />
      <div className="mb-6 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
        <div className="mb-1 font-bold">What this runs</div>
        <p>Each scenario sends a real HTTP request through the application's deny-by-default gate, JWT authentication, role authorization and resource authorization, as the seeded <b>demo</b> student and doctor accounts only. Every request creates real audit records (marked as demo runs).
        </p>
      </div>

      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            {ran > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
                <Badge tone={passedCount === ran ? 'green' : 'red'}>{passedCount} / {ran} match expectations</Badge>
                {actors && <span className="text-slate-500">Actors: student {actors.student}, other student {actors.otherStudent}, doctor {actors.doctor}</span>}
                <Link to="/admin/security" className="font-semibold text-teal-700 hover:underline">Open security dashboard</Link>
                <Link to="/admin/audit" className="font-semibold text-teal-700 hover:underline">Open audit log</Link>
              </div>
            )}
            <div className="space-y-4">
              {data.scenarios.map((s) => (
                <section key={s.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">{s.id}</div>
                      <div>
                        <h2 className="font-bold">{s.title}</h2>
                        <p className="text-sm text-slate-500">{s.explain}</p>
                        <p className="mt-1 text-xs text-slate-500">Expected: <b>{s.expected}</b>{s.id === 7 && ` (${data.alertRule.denials}+ denials within ${data.alertRule.windowMinutes} min)`}</p>
                      </div>
                    </div>
                    <button className="btn-secondary" disabled={!!running} onClick={() => run(s.id)}>{running === s.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run</button>
                  </div>
                  {results[s.id] && <ResultPanel r={results[s.id]} />}
                </section>
              ))}
            </div>

          </>
        )}
      </AsyncView>
    </>
  );
}
