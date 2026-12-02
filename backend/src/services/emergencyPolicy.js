// Pure rules for break-glass access. No database here, so they can be unit-tested offline.
const MIN_REASON = 15;
const MAX_REASON = 500;

exports.validateReason = (reason) => {
  if (typeof reason !== 'string') return 'A reason is required';
  const r = reason.trim();
  if (r.length < MIN_REASON) return `Reason must be at least ${MIN_REASON} characters`;
  if (r.length > MAX_REASON) return `Reason must be at most ${MAX_REASON} characters`;
  return null;
};

exports.expiryFrom = (now, minutes) => new Date(now.getTime() + minutes * 60 * 1000);

// Status shown to users. A stored ACTIVE grant past its expiry is EXPIRED even if no job has marked it yet.
exports.effectiveStatus = (grant, now = new Date()) => {
  if (grant.status === 'REVOKED') return 'REVOKED';
  if (grant.status === 'EXPIRED' || now >= new Date(grant.expiresAt)) return 'EXPIRED';
  return 'ACTIVE';
};

exports.isUsable = (grant, now = new Date()) => exports.effectiveStatus(grant, now) === 'ACTIVE';

// Emergency access is deliberately bounded: a few concurrent grants, a few per day.
exports.checkLimits = ({ activeCount, dayCount }, cfg) => {
  if (activeCount >= cfg.maxActivePerDoctor) return 'You already have the maximum number of active emergency grants';
  if (dayCount >= cfg.maxPerDay) return 'Daily emergency access limit reached';
  return null;
};
