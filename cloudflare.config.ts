import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

export default defineConfig({
  accountId: "60b7648adbb53b5fe5a85d6d24657976",
  worker: defineWorker((ctx) => {
    const isProduction = ctx.mode === "production";
    const canonicalOrigin = isProduction
      ? "https://phoviet.work"
      : "http://localhost:3001";

    return {
      name: "qr-ordering-pv",
      entrypoint: "./worker/index.ts",
      compatibilityDate: "2026-12-27",
      compatibilityFlags: ["nodejs_compat"],
      domains: ["phoviet.work"],
      workersDev: true,
      placement: { mode: "smart" },
      assets: {
        htmlHandling: "none",
        notFoundHandling: "none",
        runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
      },
      observability: {
        enabled: true,
        logs: {
          enabled: true,
          headSamplingRate: 1,
        },
        traces: {
          enabled: true,
          headSamplingRate: 0.1,
        },
      },
      triggers: [
        // Every minute: payment reconciliation + Web Push batch dispatch (when WEB_PUSH_ENABLED=true)
        triggers.scheduled({ schedule: "* * * * *" }),
        // Daily 03:00 UTC: cleanup orphaned menu images and store logos
        triggers.scheduled({ schedule: "0 3 * * *" }),
      ],
      env: {
        ASSETS: bindings.assets(),
        IMAGES: bindings.images(),

        // Core Supabase, cryptographic, payment & quick-PIN secrets.
        // Resolved from .env.local/.dev.vars locally, and uploaded via `cf deploy --secrets-file` in production.
        NEXT_PUBLIC_SUPABASE_URL: bindings.secret(),
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: bindings.secret(),
        SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
        TABLE_SESSION_ENCRYPTION_KEYS: bindings.secret(),
        TABLE_PIN_HMAC_KEYS: bindings.secret(),
        PICKUP_ENCRYPTION_KEYS: bindings.secret(),
        PICKUP_HMAC_KEYS: bindings.secret(),
        CRON_SECRET: bindings.secret(),
        PAYMENT_RECONCILE_SECRET: bindings.secret(),
        PAYOS_CLIENT_ID: bindings.secret(),
        PAYOS_STORE_ID: bindings.secret(),
        PAYOS_API_KEY: bindings.secret(),
        PAYOS_CHECKSUM_KEY: bindings.secret(),
        PAYOS_ACCOUNT_NUMBER: bindings.secret(),
        OWNER_TAKEAWAY_QUICK_PIN: bindings.secret(),

        // Non-secret runtime configuration.
        APP_ORIGIN: bindings.text(canonicalOrigin),
        APP_BASE_URL: bindings.text(canonicalOrigin),
        PAYMENT_RETURN_ORIGIN: bindings.text(canonicalOrigin),
        TABLE_SESSION_ACTIVE_KEY_ID: bindings.text("v1"),
        TABLE_PIN_ACTIVE_HMAC_KEY_ID: bindings.text("v1"),
        PICKUP_ACTIVE_ENCRYPTION_KEY_ID: bindings.text("v1"),
        PICKUP_ACTIVE_HMAC_KEY_ID: bindings.text("v1"),
        OWNER_TAKEAWAY_CASH_ENABLED: bindings.text("true"),
        OWNER_TAKEAWAY_QUICK_PIN_ENABLED: bindings.text("true"),
        OWNER_REALTIME_ENABLED: bindings.text("true"),
        SMART_VOICE_ENABLED: bindings.text("true"),
        WEB_PUSH_ENABLED: bindings.text("false"),
        SECURITY_CSP_ENFORCE: bindings.text("false"),
        SECURITY_DEPLOYMENT_ENV: bindings.text(
          isProduction ? "production" : "local",
        ),
        SECURITY_HSTS_ENABLED: bindings.text(isProduction ? "true" : "false"),
        TRUST_PROXY_IP: bindings.text("true"),
      },
    };
  }),
});
