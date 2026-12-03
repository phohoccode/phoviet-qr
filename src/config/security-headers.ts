/** Build-time policy. No secrets, request URLs or report collector belong here. */
type PolicyEnvironment = Pick<
  NodeJS.ProcessEnv,
  | "NODE_ENV"
  | "NEXT_PUBLIC_SUPABASE_URL"
  | "APP_BASE_URL"
  | "VERCEL_ENV"
  | "SECURITY_HSTS_ENABLED"
  | "SECURITY_DEPLOYMENT_ENV"
  | "SECURITY_CSP_ENFORCE"
>;

function httpOrigin(value?: string): URL | undefined {
  try {
    const url = new URL(value ?? "");
    if (url.username || url.password || url.search || url.hash) return;
    if (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      return url;
  } catch {
    /* Missing/invalid configuration adds no external origin. */
  }
}

export function securityHeaderRules(env: PolicyEnvironment) {
  const development = env.NODE_ENV === "development";
  const supabase = httpOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const connect = ["'self'"];
  const images = ["'self'", "data:", "blob:", "https://images.unsplash.com"];
  if (supabase) {
    connect.push(
      supabase.origin,
      `${supabase.protocol === "https:" ? "wss:" : "ws:"}//${supabase.host}`,
    );
    images.push(supabase.origin);
  }
  // Next HMR only; never copy this exception into production policy.
  if (development) connect.push("ws://localhost:*", "ws://127.0.0.1:*");
  const policy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    // Strict candidate deliberately reports Next inline hydration scripts. Enforce
    // requires a separate nonce/hash design; do not silently permit all scripts.
    `script-src 'self'${development ? " 'unsafe-eval'" : ""}`,
    // React inline styles and current Tailwind/UI style attributes need this.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `connect-src ${connect.join(" ")}`,
    `img-src ${images.join(" ")}`,
    "media-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join("; ");
  const headers = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    {
      key: "Permissions-Policy",
      value: "geolocation=(self), microphone=(), camera=(), payment=(), usb=()",
    },
    ...(env.SECURITY_CSP_ENFORCE === "true"
      ? [{ key: "Content-Security-Policy", value: policy }]
      : [{ key: "Content-Security-Policy-Report-Only", value: policy }]),
  ];
  const rules: Array<{
    source: string;
    headers: typeof headers;
    has?: Array<{ type: "host"; value: string }>;
  }> = [
    { source: "/:path*", headers },
    {
      source: "/sw.js",
      headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Cache-Control", value: "no-store, max-age=0" },
        { key: "Service-Worker-Allowed", value: "/" },
      ],
    },
    {
      source: "/site.webmanifest",
      headers: [{ key: "Cache-Control", value: "no-cache, max-age=0" }],
    },
    {
      source: "/admin.webmanifest",
      headers: [{ key: "Cache-Control", value: "no-cache, max-age=0" }],
    },
    {
      source: "/super-admin.webmanifest",
      headers: [{ key: "Cache-Control", value: "no-cache, max-age=0" }],
    },
    {
      source: "/kitchen.webmanifest",
      headers: [{ key: "Cache-Control", value: "no-cache, max-age=0" }],
    },
    {
      source: "/api/pwa/q/:code",
      headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
    },
  ];
  const app = httpOrigin(env.APP_BASE_URL);
  // Explicit operator assertion of verified production HTTPS, canonical host
  // only. No preview/local HSTS, includeSubDomains or preload.
  if (
    env.NODE_ENV === "production" &&
    env.SECURITY_DEPLOYMENT_ENV === "production" &&
    env.VERCEL_ENV !== "preview" &&
    env.SECURITY_HSTS_ENABLED === "true" &&
    app?.protocol === "https:" &&
    app.pathname === "/" &&
    !app.port &&
    !["localhost", "127.0.0.1", "[::1]"].includes(app.hostname)
  ) {
    rules.push({
      source: "/:path*",
      has: [
        {
          type: "host",
          value: app.hostname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        },
      ],
      headers: [{ key: "Strict-Transport-Security", value: "max-age=86400" }],
    });
  }
  return rules;
}
