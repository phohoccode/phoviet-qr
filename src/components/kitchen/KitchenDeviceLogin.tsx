'use client';

import React, { useState } from 'react';
import { ChefHat, Lock, Mail, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react';

interface KitchenDeviceLoginProps {
  onSuccess: () => void | Promise<void>;
  className?: string;
}

/**
 * KitchenDeviceLogin — Màn hình xác thực thiết bị Bếp (KDS B04).
 * Đồng bộ với phong cách thiết kế của Admin Login / Dashboard.
 */
export const KitchenDeviceLogin: React.FC<KitchenDeviceLoginProps> = ({
  onSuccess,
  className = '',
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/kitchen/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!res.ok) {
        if (res.status === 401) {
          setErrorMessage('Tài khoản hoặc mật khẩu thiết bị không chính xác.');
        } else if (res.status === 403) {
          setErrorMessage('Thiết bị chưa được quán cấp quyền hoặc quyền đã hết hạn.');
        } else if (res.status === 429) {
          setErrorMessage('Thiết bị đang bị giới hạn tốc độ đăng nhập. Vui lòng thử lại sau.');
        } else {
          setErrorMessage(body?.error?.message || 'Không thể đăng nhập thiết bị màn hình bếp.');
        }
        return;
      }

      await onSuccess();
    } catch {
      setErrorMessage('Không thể kết nối với hệ thống. Vui lòng kiểm tra mạng và thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      data-testid="kds-device-login"
      className={`min-h-screen w-full flex items-center justify-center p-4 bg-[#F5F6F5] text-[#17221D] select-none ${className}`}
    >
      <div className="w-full max-w-md bg-white border border-[#E5EAE6] rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] flex items-center justify-center text-[#1D725E] mb-3">
            <ChefHat className="w-8 h-8" aria-hidden="true" />
          </div>

          <span className="text-[11px] font-bold tracking-wider text-[#1D725E] uppercase mb-1">
            MÀN HÌNH BẾP
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-[#17221D] leading-tight">
            Đăng nhập Màn hình Bếp
          </h2>
          <p className="text-xs sm:text-sm text-[#68746D] mt-1.5 leading-relaxed max-w-xs">
            Dành riêng cho màn hình bếp của quán.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[#912018] text-xs font-semibold flex items-start gap-2.5 shadow-2xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-[#D92D20] mt-0.5" aria-hidden="true" />
            <span className="leading-snug">{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="kds-email"
              className="block text-xs font-bold text-[#1D2522] uppercase tracking-wider mb-1.5"
            >
              Email thiết bị
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#727B77] absolute z-10 left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="kds-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="bep@tenquan.vn"
                disabled={isLoading}
                className="w-full h-11 pl-10 pr-4 bg-white border border-[#E9ECEA] rounded-xl text-sm text-[#1D2522] placeholder-[#727B77]/60 focus:outline-none focus:border-[#35977D] focus:ring-2 focus:ring-[#35977D]/20 transition-all disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="kds-password"
              className="block text-xs font-bold text-[#1D2522] uppercase tracking-wider mb-1.5"
            >
              Mật khẩu thiết bị
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#727B77] absolute z-10 left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="kds-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                disabled={isLoading}
                className="w-full h-11 pl-10 pr-12 bg-white border border-[#E9ECEA] rounded-xl text-sm text-[#1D2522] placeholder-[#727B77]/60 focus:outline-none focus:border-[#35977D] focus:ring-2 focus:ring-[#35977D]/20 transition-all disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={isLoading}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[#727B77] hover:text-[#1D2522] rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] cursor-pointer disabled:opacity-50"
                data-testid="kds-toggle-password-visibility"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 mt-2 bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50 cursor-pointer shadow-2xs"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" aria-hidden="true" />
                <span>Đang xác thực thiết bị...</span>
              </>
            ) : (
              <span>Đăng nhập hiển thị bếp</span>
            )}
          </button>
        </form>

        <p className="text-xs text-center text-[#727B77] mt-6">
          Giữ bảo mật thông tin đăng nhập của màn hình bếp.
        </p>
      </div>
    </div>
  );
};
