import "server-only";

/** Bounded process-local counters; not durable production telemetry. */
export const METRIC_NAMES = [
  "api_requests_total", "api_errors_total", "payment_reconcile_failed_total",
  "outbox_publish_failed_total", "receipt_read_denied_total", "supabase_timeout_total",
] as const;
export type MetricName = typeof METRIC_NAMES[number];
const counters = new Map<MetricName, number>(METRIC_NAMES.map(name => [name, 0]));
export function incrementMetric(name: MetricName, amount = 1): void {
  counters.set(name, Math.min(Number.MAX_SAFE_INTEGER, (counters.get(name) ?? 0) + Math.max(0, Math.floor(amount))));
}
export function metricSnapshot(): Record<MetricName, number> {
  return Object.fromEntries(METRIC_NAMES.map(name => [name, counters.get(name) ?? 0])) as Record<MetricName, number>;
}
