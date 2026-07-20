/** Small display formatters shared across the UI. */

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

/** 12345 → "12.3K". Good for resource counters. */
export function fmtNumber(n: number): string {
  return compact.format(Math.floor(n));
}

/** Seconds → "1h 20m" / "3m 5s" / "12s". */
export function fmtDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

/** Seconds remaining until an ISO timestamp (never negative). */
export function secondsUntil(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(0, (new Date(iso).getTime() - Date.now()) / 1000);
}
