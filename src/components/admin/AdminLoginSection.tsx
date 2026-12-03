"use client";

import React, { useActionState, useId, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import {
  signInPlatformAdminAction,
  type AdminLoginActionState,
} from "@/features/admin/auth-actions";
import { Input } from "@/components/ui";

interface AdminLoginSectionProps {
  systemMessage?: string | null;
}

const initialState: AdminLoginActionState = { status: "idle" };

export const AdminLoginSection: React.FC<AdminLoginSectionProps> = ({
  systemMessage = null,
}) => {
  const emailInputId = useId();
  const passwordInputId = useId();
  const [state, formAction, isPending] = useActionState(
    signInPlatformAdminAction,
    initialState,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const emailError = state.fieldErrors?.email;
  const passwordError = state.fieldErrors?.password;
  const displayError =
    (state.status === "error" ? state.message : null) || systemMessage;

  return (
    <div className="w-full max-w-[440px] bg-white rounded-[24px] border border-slate-200/80 p-6 sm:p-8 shadow-sm">
      <div className="flex flex-col items-center text-center mb-6">
        <div className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-200 mb-3 shrink-0">
          <Image
            src="/icons/super-admin-192.png"
            alt="Logo Super Admin"
            width={56}
            height={56}
            className="w-full h-full object-cover"
            priority
          />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900 mt-1">
          Đăng nhập Super Admin
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Cổng quản trị dành cho quản trị viên nền tảng.
        </p>
      </div>

      {displayError && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}

      <form action={formAction} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor={emailInputId}
            className="block text-xs font-semibold text-slate-700"
          >
            Email Super Admin
          </label>
          <Input
            id={emailInputId}
            name="email"
            type="email"
            controlSize="xl"
            required
            hasError={Boolean(emailError)}
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@tenmien.vn"
            leftIcon={<Mail className="w-4 h-4" aria-hidden="true" />}
            aria-invalid={Boolean(emailError)}
          />
          {emailError && (
            <p className="text-xs text-rose-600">{emailError}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={passwordInputId}
            className="block text-xs font-semibold text-slate-700"
          >
            Mật khẩu
          </label>
          <Input
            id={passwordInputId}
            name="password"
            type={showPassword ? "text" : "password"}
            controlSize="xl"
            required
            hasError={Boolean(passwordError)}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nhập mật khẩu"
            leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
            rightIconClassName="right-1"
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="w-9 h-9 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            }
            aria-invalid={Boolean(passwordError)}
          />
          {passwordError && (
            <p className="text-xs text-rose-600">{passwordError}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full min-h-[46px] mt-2 rounded-xl bg-[#35977D] hover:bg-[#2a7d67] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang xác thực...</span>
            </>
          ) : (
            <span>Vào bảng điều khiển Admin</span>
          )}
        </button>
      </form>
    </div>
  );
};
