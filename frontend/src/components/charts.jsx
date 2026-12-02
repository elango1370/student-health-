// One small chart, drawn as inline SVG (no chart library): stacked bars of security events over time.
const COLORS = { success: 'fill-teal-600', failed: 'fill-amber-500', denied: 'fill-rose-600' };

function label(t, bucket) {
  const d = new Date(t);
  return bucket === 'day' ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : `${String(d.getUTCHours()).padStart(2, '0')}:00`;
}

export function EventsChart({ series, bucket }) {
  const W = 640, H = 210, L = 34, R = 8, T = 10, B = 26;
  const total = series.reduce((n, p) => n + p.success + p.failed + p.denied, 0);
  const max = Math.max(1, ...series.map((p) => p.success + p.failed + p.denied));
  const bw = (W - L - R) / series.length;
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const every = Math.ceil(series.length / 8);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Security events per ${bucket}: ${total} in total`}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} className="stroke-slate-200" />
            <text x={L - 6} y={y(max * f) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">{Math.round(max * f)}</text>
          </g>
        ))}
        {series.map((p, i) => {
          let top = H - B;
          const x = L + i * bw + bw * 0.15;
          const w = bw * 0.7;
          return (
            <g key={p.t}>
              <title>{`${label(p.t, bucket)} · ${p.success} successful logins, ${p.failed} failed logins, ${p.denied} denied requests`}</title>
              {['success', 'failed', 'denied'].map((k) => {
                const h = (H - T - B) * (p[k] / max);
                top -= h;
                return h > 0 ? <rect key={k} x={x} y={top} width={w} height={h} rx="1.5" className={COLORS[k]} /> : null;
              })}
              {i % every === 0 && <text x={x + w / 2} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[10px]">{label(p.t, bucket)}</text>}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        {[['Successful logins', 'bg-teal-600'], ['Failed logins', 'bg-amber-500'], ['Denied requests', 'bg-rose-600']].map(([t, c]) => (
          <span key={t} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${c}`} />{t}</span>
        ))}
        {total === 0 && <span className="text-slate-400">No events in this period yet.</span>}
      </div>
    </div>
  );
}
