/**
 * Detects whether code is executing inside the Cloudflare Workers (workerd) runtime.
 */
export function isCloudflareWorkersRuntime(): boolean {
  return (
    typeof navigator !== "undefined" &&
    navigator.userAgent === "Cloudflare-Workers"
  );
}
