export function formatRuntimeMs(value) {
  const ms = Number(value);
  if (value == null || value === '' || !Number.isFinite(ms) || ms < 0) return '—';
  return (Math.round(ms * 100) / 100).toFixed(2) + ' ms';
}

export function formatRuntimeSeconds(value) {
  const seconds = Number(value);
  return value == null || value === '' || !Number.isFinite(seconds) || seconds < 0
    ? '—' : formatRuntimeMs(seconds * 1000);
}

export function formatMemoryKb(value) {
  const kb = Number(value);
  if (value == null || value === '' || !Number.isFinite(kb) || kb < 0) return '—';
  return kb >= 1024 ? (kb / 1024).toFixed(2) + ' MB' : (Math.round(kb * 100) / 100).toString() + ' KB';
}

export function formatPercentValue(value) {
  const percent = Number(value);
  if (value == null || !Number.isFinite(percent)) return '—';
  return (Math.round(percent * 10) / 10).toString() + '%';
}

export function progressPercent(part, total) {
  const numerator = Number(part), denominator = Number(total);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round(numerator / denominator * 1000) / 10));
}

export const plural = (count, singular, pluralForm = singular + 's') =>
  count === 1 ? singular : pluralForm;

export const displayText = value => value === null || value === undefined || value === '' ? '—' : value;
