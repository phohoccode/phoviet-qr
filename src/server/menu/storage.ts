import "server-only";
import { randomUUID } from "node:crypto";
import { ApiFault } from "@/server/security/api";
import type { OwnerContext } from "@/server/auth/verify-owner";
import {
  getStorageCacheControl,
  validateAndNormalizeServerImage,
} from "@/server/images/upload";
import { hotfixRpc, menuStorageClient, ownerScope } from "./hotfix";

const BUCKET = "menu-images";
const LOGO_RATE_LIMIT_PER_MINUTE = 20;
const ORPHAN_LOGO_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function publicUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) throw new ApiFault("UPLOAD_FAILED");
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/${path}`;
}

export function extractStoreBrandingStoragePath(
  storeId: string,
  url?: string | null,
): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const prefix = `/storage/v1/object/public/${BUCKET}/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    const relativePath = parsed.pathname.slice(prefix.length);
    const pattern = new RegExp(
      `^stores/${storeId}/branding/[a-f0-9-]{36}\\.(jpg|png|webp)$`,
    );
    return pattern.test(relativePath) ? relativePath : null;
  } catch {
    return null;
  }
}

export function extractAnyStoreStoragePath(url?: string | null): {
  storeId: string;
  folder: "uploads" | "branding";
  path: string;
} | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const prefix = `/storage/v1/object/public/${BUCKET}/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    const relativePath = parsed.pathname.slice(prefix.length);
    const match = relativePath.match(
      /^stores\/([a-f0-9-]{36})\/(uploads|branding)\/([a-f0-9-]{36}\.(jpg|png|webp))$/,
    );
    if (!match) return null;
    return {
      storeId: match[1]!,
      folder: match[2] as "uploads" | "branding",
      path: relativePath,
    };
  } catch {
    return null;
  }
}

async function isBrandingPathReferenced(
  storeId: string,
  path: string,
): Promise<boolean> {
  const client = menuStorageClient();
  const suffix = `/storage/v1/object/public/${BUCKET}/${path}`;

  const { data: storeRow, error: storeErr } = await client
    .from("stores")
    .select("profile_config")
    .eq("id", storeId)
    .maybeSingle<{ profile_config?: { branding?: { logoUrl?: string | null } } }>();

  if (storeErr) return true;
  const activeLogoUrl = storeRow?.profile_config?.branding?.logoUrl ?? null;
  if (activeLogoUrl && activeLogoUrl.endsWith(suffix)) {
    return true;
  }

  const { count, error: itemErr } = await client
    .from("menu_items")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("image_path", path);

  if (itemErr || (count ?? 0) > 0) {
    return true;
  }

  return false;
}

export async function removeUnreferencedStoreBrandingLogo(
  storeId: string,
  path: string,
): Promise<boolean> {
  if (
    !new RegExp(
      `^stores/${storeId}/branding/[a-f0-9-]{36}\\.(jpg|png|webp)$`,
    ).test(path)
  ) {
    return false;
  }
  const inUse = await isBrandingPathReferenced(storeId, path).catch(() => true);
  if (inUse) return false;
  const client = menuStorageClient();
  const { error } = await client.storage
    .from(BUCKET)
    .remove([path])
    .catch(() => ({ error: true }));
  return !error;
}

async function enforceStoreLogoRateLimit(owner: OwnerContext): Promise<void> {
  const client = menuStorageClient();
  const { data, error } = await client.rpc("p2_rate", {
    p_key: `owner:${owner.authUserId}:logo_upload`,
    p_limit: LOGO_RATE_LIMIT_PER_MINUTE,
  });
  if (error) {
    throw new ApiFault("UPLOAD_FAILED");
  }
  const retryAfterSeconds = typeof data === "number" ? data : Number(data ?? 0);
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    throw new ApiFault("RATE_LIMITED", {
      retryAfterSeconds: Math.max(1, Math.min(60, Math.round(retryAfterSeconds))),
    });
  }
}

export async function uploadMenuImage(owner: OwnerContext, file: File) {
  const { bytes, contentType, extension } =
    await validateAndNormalizeServerImage(file, "product");
  const path = `stores/${owner.storeId}/uploads/${randomUUID()}.${extension}`;
  const url = publicUrl(path);
  const reserved = await hotfixRpc<{ expiresAt: string }>(
    "hf01_owner_execute",
    "reserve_image",
    { ...ownerScope(owner), path, url },
  );
  const client = menuStorageClient();
  const uploaded = await client.storage
    .from(BUCKET)
    .upload(path, bytes, {
      contentType,
      upsert: false,
      cacheControl: getStorageCacheControl("public"),
    })
    .catch(() => ({ error: true }));
  if (uploaded.error) {
    await client.storage.from(BUCKET).remove([path]).catch(() => undefined);
    await hotfixRpc("hf01_owner_execute", "abort_image", {
      ...ownerScope(owner),
      path,
    }).catch(() => undefined);
    throw new ApiFault("UPLOAD_FAILED");
  }
  try {
    await hotfixRpc("hf01_owner_execute", "ready_image", {
      ...ownerScope(owner),
      path,
    });
  } catch (error) {
    await client.storage.from(BUCKET).remove([path]).catch(() => undefined);
    await hotfixRpc("hf01_owner_execute", "abort_image", {
      ...ownerScope(owner),
      path,
    }).catch(() => undefined);
    if (error instanceof ApiFault && error.code === "FORBIDDEN") throw error;
    throw new ApiFault("UPLOAD_FAILED");
  }
  return { url, imageUrl: url, storagePath: path, expiresAt: reserved.expiresAt };
}

/**
 * Uploads a store branding logo using the `avatar` preset (256px max, WebP) and
 * per-owner upload rate limiting, stored under `stores/<storeId>/branding/`.
 */
export async function uploadStoreLogo(owner: OwnerContext, file: File) {
  await enforceStoreLogoRateLimit(owner);
  const { bytes, contentType, extension } =
    await validateAndNormalizeServerImage(file, "avatar");
  const path = `stores/${owner.storeId}/branding/${randomUUID()}.${extension}`;
  const url = publicUrl(path);
  const client = menuStorageClient();
  const uploaded = await client.storage
    .from(BUCKET)
    .upload(path, bytes, {
      contentType,
      upsert: false,
      cacheControl: getStorageCacheControl("public"),
    })
    .catch(() => ({ error: true }));
  if (uploaded.error) {
    await client.storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw new ApiFault("UPLOAD_FAILED");
  }
  return { url, logoUrl: url, storagePath: path };
}

async function cleanupOrphanStoreLogos(storeId?: string): Promise<number> {
  const client = menuStorageClient();
  const query = storeId
    ? client.from("stores").select("id, profile_config").eq("id", storeId)
    : client.from("stores").select("id, profile_config").limit(50);

  const { data: stores, error } = await query;
  if (error || !stores || stores.length === 0) return 0;

  let removedCount = 0;
  const cutoffMs = Date.now() - ORPHAN_LOGO_MAX_AGE_MS;

  for (const row of stores as Array<{
    id: string;
    profile_config?: { branding?: { logoUrl?: string | null } } | null;
  }>) {
    const prefix = `stores/${row.id}/branding`;
    const activePath = extractStoreBrandingStoragePath(
      row.id,
      row.profile_config?.branding?.logoUrl ?? null,
    );

    const { data: objects, error: listErr } = await client.storage
      .from(BUCKET)
      .list(prefix, { limit: 25 });

    if (listErr || !objects || objects.length === 0) continue;

    const candidates = objects
      .filter((obj) => {
        if (!obj.name || !/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(obj.name)) {
          return false;
        }
        const fullPath = `${prefix}/${obj.name}`;
        if (fullPath === activePath) return false;
        const createdMs = obj.created_at ? Date.parse(obj.created_at) : NaN;
        return Number.isFinite(createdMs) && createdMs <= cutoffMs;
      })
      .map((obj) => `${prefix}/${obj.name}`);

    if (candidates.length === 0) continue;
    const { error: rmErr } = await client.storage
      .from(BUCKET)
      .remove(candidates)
      .catch(() => ({ error: true }));
    if (!rmErr) {
      removedCount += candidates.length;
    }
  }

  return removedCount;
}

/** Scheduled daily and after owner menu reads. Failure leaves a
 * leased deleting record for retry; it never rolls back the replacement image. */
export async function cleanupMenuImages(storeId?: string) {
  const paths = await hotfixRpc<string[]>(
    "hf01_image_cleanup",
    "claim",
    storeId ? { storeId } : {},
  );
  const client = menuStorageClient();
  const validPaths = paths.filter((path) =>
    /^stores\/[a-f0-9-]{36}\/uploads\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path),
  );
  let removed = 0;
  if (validPaths.length > 0) {
    const result = await client.storage
      .from(BUCKET)
      .remove(validPaths)
      .catch(() => ({ error: true }));
    if (!result.error) {
      const done = await hotfixRpc<{ removed: number }>(
        "hf01_image_cleanup",
        "done_batch",
        { paths: validPaths },
      );
      removed = done.removed;
    }
  }

  const orphanLogosRemoved = await cleanupOrphanStoreLogos(storeId).catch(() => 0);
  return {
    removed: removed + orphanLogosRemoved,
    pending: paths.length - removed,
  };
}
