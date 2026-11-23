"use client";

import { useState, useCallback, useRef } from "react";
import type {
  OwnerWebPushAdapter,
  PushPreferences,
  WebPushDeviceInfo,
  WebPushStatus,
} from "@/features/owner/web-push-types";
import { defaultOwnerWebPushAdapter, detectDeviceInfo } from "@/features/owner/web-push-client";
import { initialStatus } from "./web-push-browser";
import { useWebPushSync, type WebPushWork } from "./use-web-push-sync";
import { useWebPushCommands } from "./use-web-push-commands";

export interface UseOwnerWebPushOptions {
  adapter?: OwnerWebPushAdapter;
  mockDeviceInfo?: Partial<WebPushDeviceInfo>;
  mockStatus?: WebPushStatus;
}
export interface UseOwnerWebPushReturn {
  status: WebPushStatus;
  deviceInfo: WebPushDeviceInfo;
  preferences: PushPreferences | null;
  isLoading: boolean;
  isTesting: boolean;
  errorMessage: string | null;
  successMessage: string | null;
  enablePush: () => Promise<void>;
  disablePush: () => Promise<void>;
  sendTestPush: () => Promise<void>;
  updatePreferences: (patch: Partial<PushPreferences>) => Promise<void>;
  resyncStatus: () => Promise<void>;
  clearMessages: () => void;
}


export function useOwnerWebPush(
  options: UseOwnerWebPushOptions = {},
): UseOwnerWebPushReturn {
  const adapter = options.adapter || defaultOwnerWebPushAdapter;
  const [deviceInfo, setDeviceInfo] = useState<WebPushDeviceInfo>(() => ({
    ...detectDeviceInfo(),
    ...options.mockDeviceInfo,
  }));
  const [status, setStatus] = useState<WebPushStatus>(() =>
    initialStatus(
      { ...detectDeviceInfo(), ...options.mockDeviceInfo },
      options.mockStatus,
      !!options.mockDeviceInfo,
    ),
  );
  const [preferences, setPreferences] = useState<PushPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [configReady, setConfigReady] = useState(
    Boolean(options.mockStatus || options.mockDeviceInfo),
  );
  const [isTesting, setIsTesting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const workRef = useRef<WebPushWork>({
    activeSubscription: null,
    disabled: false,
    config: null,
    sync: null,
    syncEpoch: 0,
    mutating: false,
    verifyAttempt: 0,
    disableAttempt: 0,
    epoch: 0,
    mounted: true,
  });

  const clearMessages = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);

  const context = {
    adapter,
    mockDeviceInfo: options.mockDeviceInfo,
    workRef,
    clearMessages,
    setDeviceInfo,
    setErrorMessage,
    setPreferences,
    setStatus,
  };
  const { loadConfig, resyncStatus } = useWebPushSync({ ...context, setConfigReady });
  const { enablePush, disablePush, sendTestPush, updatePreferences } =
    useWebPushCommands({
      ...context,
      loadConfig,
      resyncStatus,
      setIsLoading,
      setIsTesting,
      setSuccessMessage,
    });

  return {
    status,
    deviceInfo,
    preferences,
    isLoading: isLoading || !configReady,
    isTesting,
    errorMessage,
    successMessage,
    enablePush,
    disablePush,
    sendTestPush,
    updatePreferences,
    resyncStatus,
    clearMessages,
  };
}
