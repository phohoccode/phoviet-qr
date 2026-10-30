import "server-only";
import { NextRequest } from "next/server";
import { apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { withApiTrace } from "@/server/security/trace";
import { pushEmptyInput, pushPreferencePatch, pushSubscribeInput, pushTestInput } from "@/lib/validations/push";
import { PUSH_EVENT_TYPES } from "@/types/contracts/push";
import { requirePushOwner } from "./identity";
import { pushConfig, PushConfigurationFault } from "./config";
import { PushFault, pushFailure } from "./errors";
import { currentPushDevice, deviceToken, PUSH_DEVICE_COOKIE, queuePushTest, registerPushDevice, removePushDevice, updatePushPreferences } from "./service";

export function pushOwnerHandler(action: "config" | "get" | "subscribe" | "remove" | "preferences" | "test") {
  return (request: NextRequest) => withApiTrace(request, async () => {
    try {
      noQuery(request);
      if (!["config", "get"].includes(action)) checkOrigin(request);
      const owner = await requirePushOwner();
      const token = deviceToken(request.cookies.get(PUSH_DEVICE_COOKIE)?.value);
      if (action === "config") {
        let key: { publicKey: string; keyId: string } | null = null;
        let configurationIssue: string | null = null, configurationMessage: string | null = null;
        try { key = pushConfig(); } catch (e) {
          if (!(e instanceof PushFault)) throw e;
          if (e instanceof PushConfigurationFault) { configurationIssue = e.configurationIssue; configurationMessage = e.configurationMessage; }
        }
        return apiSuccess({ enabled: !!key, publicKey: key?.publicKey ?? null, keyId: key?.keyId ?? null,
          configurationIssue, configurationMessage,
          serviceWorkerUrl: "/sw.js", scope: "/", eventTypes: PUSH_EVENT_TYPES,
          supportedPolicy: { secureContextRequired: true, iosHomeScreenRequired: true, minIosVersion: "16.4", deliveryGuaranteed: false } });
      }
      if (action === "get") return apiSuccess(await currentPushDevice(owner, token));
      if (action === "subscribe") {
        const input = await readJson(request, pushSubscribeInput);
        const result = await registerPushDevice(owner, token, input.subscription);
        const response = apiSuccess(result.state);
        response.cookies.set(PUSH_DEVICE_COOKIE, result.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400 });
        return response;
      }
      if (action === "preferences") return apiSuccess(await updatePushPreferences(owner, token, await readJson(request, pushPreferencePatch)));
      if (action === "test") { const input = await readJson(request, pushTestInput); return apiSuccess(await queuePushTest(owner, token, input.requestId)); }
      await readJson(request, pushEmptyInput);
      const response = apiSuccess(await removePushDevice(owner, token));
      response.cookies.set(PUSH_DEVICE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
      return response;
    } catch (error) { return pushFailure(error); }
  });
}
