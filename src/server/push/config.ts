import "server-only";
import { createECDH } from "node:crypto";
import { PushFault } from "./errors";

const configurationMessages = {
  DISABLED: "Tính năng thông báo hiện đang tạm tắt trên hệ thống.",
  VAPID_KEY_INVALID: "Cấu hình khóa thông báo bị thiếu hoặc sai định dạng.",
  VAPID_KEY_MISMATCH: "Cặp khóa thông báo không khớp nhau.",
  VAPID_KEY_ID_INVALID: "Mã định danh khóa thông báo chỉ gồm 1–40 ký tự chữ, số, gạch ngang hoặc gạch dưới.",
  VAPID_SUBJECT_INVALID: "Địa chỉ liên hệ thông báo phải có dạng mailto:email hoặc https://domain.",
} as const;

export class PushConfigurationFault extends PushFault {
  constructor(readonly configurationIssue: keyof typeof configurationMessages) {
    super("PUSH_DISABLED");
  }
  get configurationMessage() { return configurationMessages[this.configurationIssue]; }
}

export function pushConfig() {
  if (process.env.WEB_PUSH_ENABLED !== "true")
    throw new PushConfigurationFault("DISABLED");
  try {
    const publicKey = process.env.VAPID_PUBLIC_KEY ?? "",
      privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
    const keyId = process.env.VAPID_KEY_ID ?? "v1",
      subject = process.env.VAPID_SUBJECT ?? "";
    if (
      !/^[A-Za-z0-9_-]{87}$/.test(publicKey) ||
      !/^[A-Za-z0-9_-]{43}$/.test(privateKey)
    )
      throw new PushConfigurationFault("VAPID_KEY_INVALID");
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(keyId)) throw new PushConfigurationFault("VAPID_KEY_ID_INVALID");
    const pair = createECDH("prime256v1");
    pair.setPrivateKey(Buffer.from(privateKey, "base64url"));
    if (pair.getPublicKey().toString("base64url") !== publicKey) throw new PushConfigurationFault("VAPID_KEY_MISMATCH");
    try {
      const url = new URL(subject);
      if (!["https:", "mailto:"].includes(url.protocol) || url.username || url.password) throw Error();
      if (url.protocol === "mailto:" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.pathname)) throw Error();
    } catch { throw new PushConfigurationFault("VAPID_SUBJECT_INVALID"); }
    return { publicKey, privateKey, keyId, subject };
  } catch (error) {
    if (error instanceof PushConfigurationFault) throw error;
    throw new PushConfigurationFault("VAPID_KEY_INVALID");
  }
}
