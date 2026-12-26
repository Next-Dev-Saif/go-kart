/** Stable, tabular-friendly race timing with configurable fractional precision. */
export function formatRaceTime(seconds: number, precision = 1): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const scale = 10 ** precision;
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}.${String(Math.floor((safe % 1) * scale)).padStart(precision, '0')}`;
}
