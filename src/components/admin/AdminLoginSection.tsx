"use client";

import React, { useActionState, useId, useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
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
        <div className="w-12 h-12 rounded-2xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center mb-3">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#35977D]">
          Platform Administration
        </span>
        <h1 className="text-xl font-extrabold text-slate-900 mt-1">
          Đăng nhập Super Admin
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Cổng quản trị toàn hệ thống dành riêng cho chủ nền tảng.
        </p>
      </div>

      {displayError && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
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
          <div className="relative">
            <Mail
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              id={emailInputId}
              name="email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@platform.vn"
              className="pl-10 min-h-[44px]"
              aria-invalid={Boolean(emailError)}
            />
          </div>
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
          <div className="relative">
            <Lock
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              id={passwordInputId}
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
              className="pl-10 pr-11 min-h-[44px]"
              aria-invalid={Boolean(passwordError)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
          {passwordError && (
            <p className="text-xs text-rose-600">{passwordError}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full min-h-[46px] rounded-xl bg-[#35977D] hover:bg-[#2a7d67] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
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
