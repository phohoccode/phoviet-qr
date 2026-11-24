import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  bootstrapConnection,
  createBootstrapClient,
  getOrCreateBootstrapUser,
  kdsBootstrapStoreKey,
} from "./bootstrap-auth.mjs";

export class KdsBootstrapError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "KdsBootstrapError";
    this.code = code;
  }
}

function fail(code, message) {
  throw new KdsBootstrapError(code, message);
}

const schema = z.object({
  ...bootstrapConnection,
  KDS_BOOTSTRAP_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  KDS_BOOTSTRAP_PASSWORD: z.string().min(12).max(72),
  KDS_BOOTSTRAP_STORE_ID: z.uuid(),
  KDS_BOOTSTRAP_TTL_DAYS: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(365)),
});

export function isKdsBootstrapEnabled(env) {
  const enabled = env.KDS_BOOTSTRAP_ENABLED?.trim();
  if (enabled === "false") return false;
  // Credentials are an explicit opt-in for deployments that predate the flag.
  return Boolean(
    enabled || env.KDS_BOOTSTRAP_EMAIL?.trim() || env.KDS_BOOTSTRAP_PASSWORD,
  );
}

export function readKdsBootstrapEnv(env) {
  if (!isKdsBootstrapEnabled(env)) return null;
  const enabled = env.KDS_BOOTSTRAP_ENABLED?.trim();
  if (enabled && enabled !== "true")
    fail("config_invalid", "KDS_BOOTSTRAP_ENABLED must be true or false.");
  const result = schema.safeParse({
    ...env,
    KDS_BOOTSTRAP_STORE_ID:
      env.KDS_BOOTSTRAP_STORE_ID?.trim() || env.OWNER_BOOTSTRAP_STORE_ID,
    KDS_BOOTSTRAP_TTL_DAYS: env.KDS_BOOTSTRAP_TTL_DAYS?.trim() || "30",
  });
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join("."));
    fail(
      "config_invalid",
      `Invalid KDS bootstrap settings: ${fields.join(", ")}. See .env.example.`,
    );
  }
  if (
    result.data.KDS_BOOTSTRAP_EMAIL ===
    env.OWNER_BOOTSTRAP_EMAIL?.trim().toLowerCase()
  ) {
    fail(
      "owner_conflict",
      "Configure a separate Auth email for the kitchen device.",
    );
  }
  return result.data;
}

const grantErrors = {
  store_not_found: "The configured KDS store does not exist.",
  owner_conflict: "Configure a separate Auth email for the kitchen device.",
  store_conflict: "The device is already assigned to a different store.",
  grant_revoked:
    "The device grant was revoked. Use an authorized replacement account.",
  grant_expired:
    "The device grant expired. Renew it explicitly or use an authorized replacement account.",
  auth_user_invalid: "The device no longer has a confirmed Auth account.",
  identity_conflict: "The Auth email is already in use by a non-KDS account.",
};

export async function bootstrapKds(env, makeClient = createClient) {
  const config = readKdsBootstrapEnv(env);
  if (!config) return { status: "disabled" };
  const client = createBootstrapClient(config, makeClient);

  async function grantDevice(authUserId) {
    const { data, error } = await client.rpc("kds_bootstrap_device", {
      p_store_id: config.KDS_BOOTSTRAP_STORE_ID,
      p_auth_user_id: authUserId,
      p_ttl_days: config.KDS_BOOTSTRAP_TTL_DAYS,
      p_identity: kdsBootstrapStoreKey,
    });
    if (error?.code === "PGRST202")
      fail(
        "migration_required",
        "Apply migration 20261124000100_kds_bootstrap_identity.sql to the configured project.",
      );
    if (error)
      fail(
        "database_unavailable",
        "Cannot access KDS bootstrap. Check the database and service-role key.",
      );
    if (Object.hasOwn(grantErrors, data)) fail(data, grantErrors[data]);
    return data;
  }

  // Verify the schema and destination store before writing to Supabase Auth.
  if ((await grantDevice(null)) !== "ready")
    fail("grant_unavailable", "Cannot verify the KDS bootstrap destination.");
  const { user, created } = await getOrCreateBootstrapUser(
    client.auth.admin,
    config.KDS_BOOTSTRAP_EMAIL,
    config.KDS_BOOTSTRAP_PASSWORD,
    fail,
    { [kdsBootstrapStoreKey]: config.KDS_BOOTSTRAP_STORE_ID },
  );
  const grant = await grantDevice(user.id);
  if (grant === "existing") return { status: "existing" };
  if (grant === "granted") return { status: created ? "created" : "linked" };
  fail(
    "grant_unavailable",
    "Cannot grant KDS access. Retry after checking the configured project.",
  );
}
