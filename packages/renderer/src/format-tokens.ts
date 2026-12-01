/** Compact token figure. Under 1,000: exact. Under 1,000,000: thousands to one decimal + `k`.
 * Otherwise millions to one decimal + `M`. A trailing `.0` is dropped. Rounding is half-up at the
 * displayed precision and promotes the unit when it carries over: 999950 -> `1M`, not `1000k`,
 * while 999949 -> `999.9k`. */
export function formatTokens(n: number): string {
  if (n < 1000) return String(n);
  const k = Math.round(n / 100) / 10;
  if (k < 1000) return `${trim(k)}k`;
  return `${trim(Math.round(n / 100_000) / 10)}M`;
}

const trim = (x: number) => x.toFixed(1).replace(/\.0$/, '');

/** Exact count with thousands separators, for assistive technology. */
export const exactTokens = (n: number) => n.toLocaleString('en-US');
