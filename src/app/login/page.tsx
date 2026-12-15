"use client";

import { V5Icon } from "@/components/v5/ui/lucide-icon";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/Toast";
import { clearPermissionsCache } from "@/hooks/usePermissions";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (customUser?: string, customPass?: string) => {
    const userToLogin = customUser || username;
    const passToLogin = customPass || password;

    if (!userToLogin.trim()) {
      setError("Vui lòng nhập mã cán bộ hoặc tên đăng nhập");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: userToLogin.trim(), password: passToLogin, remember: rememberSession }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Thông tin tài khoản hoặc mật khẩu không chính xác");
      }

      // Phiên đăng nhập chỉ dùng cookie HttpOnly do API đặt — KHÔNG lưu JWT/người dùng
      // vào localStorage (tránh lộ token qua XSS). Chỉ xóa cache quyền của tài khoản cũ.
      clearPermissionsCache();
      // Dọn khoá phiên do bản cũ để lại (nếu người dùng chưa tải lại trang).
      localStorage.removeItem("token");
      localStorage.removeItem("currentUser");

      toast.success("Đăng nhập thành công! Đang chuyển hướng...");
      // Tài khoản khởi tạo: bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên.
      if (data.mustChangePassword) {
        router.push("/change-password");
        router.refresh();
        return;
      }
      // Quay lại đúng trang đã yêu cầu trước khi bị chặn (middleware ?redirect=), chống open-redirect
      let dest = "/";
      try {
        const sp = new URLSearchParams(window.location.search);
        const r = sp.get("redirect") || "";
        if (r.startsWith("/") && !r.startsWith("//") && !r.startsWith("/login")) dest = r;
      } catch {}
      if (data.user?.role === "SYSTEM_ADMIN" && dest === "/") {
        dest = "/admin/system";
      }
      router.push(dest);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Lỗi kết nối máy chủ");
      toast.error(err.message || "Đăng nhập thất bại");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-transparent text-v5-ink flex flex-col lg:flex-row antialiased">
      {/* =========================================================================
          LEFT HERO PANEL (DESKTOP ONLY — Split-screen Enterprise Layout)
          ========================================================================= */}
      <section className="hidden lg:flex lg:w-1/2 xl:w-[54%] bg-v5-accent text-white flex-col justify-between p-10 xl:p-14 relative overflow-hidden shadow-sm">
        {/* Subtle decorative background ambient elements */}
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-v5-accent/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-white/5 blur-3xl pointer-events-none" />
        
        {/* Top Header & Official Insignia */}
        <div className="relative z-10 flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/images/logo-haiquan.png"
              alt="Logo Hải quan Việt Nam"
              className="w-14 h-14 rounded-full object-cover shadow-sm ring-4 ring-white/10 shrink-0 bg-v5-surface"
            />
            <div className="flex flex-col">
              <h2 className="text-lg xl:text-xl font-bold tracking-tight text-white leading-snug">
                HẢI QUAN CỬA KHẨU QUỐC TẾ TÀ LÙNG
              </h2>
              <span className="text-xs text-white/70">
                Bộ phận Công nghệ thông tin &amp; Điều hành tác nghiệp
              </span>
            </div>
          </div>
        </div>

        {/* Center Main Showcase & Bento Operational Highlights */}
        <div className="relative z-10 my-auto py-8 flex flex-col gap-6">
          <div className="flex flex-col gap-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 w-fit">
              <span className="w-2 h-2 rounded-full bg-v5-gold animate-pulse" />
              <span className="text-xs font-semibold tracking-wide uppercase text-white">
                HỆ THỐNG ĐIỀU HÀNH SỐ HÓA HẢI QUAN TÀ LÙNG
              </span>
            </div>
            <h1 className="text-2xl xl:text-3xl font-extrabold text-white tracking-tight leading-tight mt-1">
              Quản Lý Kế Hoạch &amp; Điều Hành Tác Nghiệp Hải Quan
            </h1>
            <p className="text-sm xl:text-base text-white/85 leading-relaxed">
              Nền tảng tổng hợp số liệu giao ban, điều hành công việc, chấm công và xuất biểu mẫu đánh giá hàng tháng/quý tự động cho toàn đơn vị.
            </p>
          </div>

          {/* 4 Feature Highlights Grid */}
          <div className="grid grid-cols-2 gap-3.5 max-w-xl">
            <div className="p-3.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 flex flex-col gap-1.5 hover:bg-white/15 transition-colors">
              <div className="flex items-center gap-2 text-v5-gold">
                <V5Icon name="calendar_month" className="text-[20px]" />
                <span className="text-xs font-bold uppercase tracking-wider text-white">Kế hoạch &amp; Giao việc</span>
              </div>
              <p className="text-xs text-white/80 leading-normal">
                Lập kế hoạch, phân công nhiệm vụ và theo dõi tiến độ theo 6 nhóm nghiệp vụ chuẩn.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 flex flex-col gap-1.5 hover:bg-white/15 transition-colors">
              <div className="flex items-center gap-2 text-v5-gold">
                <V5Icon name="touch_app" className="text-[20px]" />
                <span className="text-xs font-bold uppercase tracking-wider text-white">Giao ban số liệu</span>
              </div>
              <p className="text-xs text-white/80 leading-normal">
                Nhập số phát sinh hoặc lũy kế linh hoạt, tự động tổng hợp bảng điều hành tuần/tháng.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 flex flex-col gap-1.5 hover:bg-white/15 transition-colors">
              <div className="flex items-center gap-2 text-v5-gold">
                <V5Icon name="table_view" className="text-[20px]" />
                <span className="text-xs font-bold uppercase tracking-wider text-white">Biểu mẫu &amp; KQ tháng</span>
              </div>
              <p className="text-xs text-white/80 leading-normal">
                Tự động đồng bộ kết quả công tác tháng và xuất biểu mẫu 01A/01B, 02C/2D/2E theo quy định.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 flex flex-col gap-1.5 hover:bg-white/15 transition-colors">
              <div className="flex items-center gap-2 text-v5-gold">
                <V5Icon name="verified_user" className="text-[20px]" />
                <span className="text-xs font-bold uppercase tracking-wider text-white">Bảo mật &amp; Nhật ký</span>
              </div>
              <p className="text-xs text-white/80 leading-normal">
                Phân quyền chặt chẽ theo đơn vị, lưu vết đầy đủ lịch sử nhập liệu và phê duyệt.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Operational Status */}
        <div className="relative z-10 pt-4 border-t border-white/15 flex items-center justify-between text-xs text-white/80">
          <div className="flex items-center gap-2">
            <V5Icon name="lock" className="text-v5-gold text-[16px]" />
            <span>Xác thực an toàn nội bộ</span>
          </div>
          <span className="font-mono text-white/60">Mã đơn vị: HQTL-2026</span>
        </div>
      </section>

      {/* =========================================================================
          RIGHT AUTHENTICATION PANEL (Responsive for both Mobile & Desktop)
          ========================================================================= */}
      <section className="w-full lg:w-1/2 xl:w-[46%] flex flex-col justify-center items-center p-6 sm:p-10 lg:p-12 xl:p-14 min-h-screen bg-transparent overflow-y-auto">
        <div className="w-full max-w-[420px] flex flex-col gap-space-md py-4">
          {/* Mobile Top Brand Header (Shown only on small screens) */}
          <div className="lg:hidden flex flex-col items-center text-center pb-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-v5-gold-soft shadow-sm mb-3">
              <V5Icon name="verified_user" className="text-v5-gold-ink text-[14px]" />
              <span className="text-[11px] text-v5-gold-ink uppercase tracking-wider font-semibold">
                CỔNG ĐĂNG NHẬP NỘI BỘ
              </span>
            </div>
            <img
              src="/images/logo-haiquan.png"
              alt="Logo Hải quan Việt Nam"
              className="w-12 h-12 rounded-full object-cover bg-v5-surface shadow-md mb-2"
            />
            <p className="text-[11px] text-v5-muted uppercase tracking-widest font-semibold">
              HẢI QUAN CỬA KHẨU QUỐC TẾ TÀ LÙNG
            </p>
            <h1 className="font-headline-md text-v5-ink mt-0.5 leading-snug font-bold">
              HỆ THỐNG QUẢN LÝ KẾ HOẠCH &amp; CÔNG VIỆC
            </h1>
          </div>

          {/* Desktop Form Header Banner */}
          <div className="hidden lg:flex flex-col gap-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-v5-gold-soft border border-v5-gold/30 w-fit mb-1">
              <V5Icon name="verified_user" className="text-v5-gold-ink text-[13px]" />
              <span className="text-[11px] text-v5-gold-ink uppercase font-semibold">
                CỔNG ĐĂNG NHẬP NỘI BỘ CHI CỤC
              </span>
            </div>
            <h2 className="font-headline-lg text-v5-ink font-bold tracking-tight text-2xl">
              Đăng Nhập Cổng Tác Nghiệp
            </h2>
            <p className="text-v5-muted text-sm">
              Nhập mã định danh công chức và mật khẩu được cấp để truy cập:
            </p>
          </div>

          {/* Authentication Alert Box (Error) */}
          {error && (
            <div className="w-full bg-v5-danger-soft rounded-lg p-3 flex items-start gap-2 shadow-sm border border-v5-danger/20 transition-panel">
              <V5Icon name="error" className="text-v5-danger text-[18px] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-v5-danger font-bold">Đăng nhập không thành công</span>
                  <button
                    className="text-v5-danger/70 hover:text-v5-danger p-0.5"
                    onClick={() => setError(null)}
                    type="button"
                  >
                    <V5Icon name="close" className="text-[15px]" />
                  </button>
                </div>
                <p className="text-xs text-v5-muted mt-0.5 leading-normal">
                  {error}
                </p>
              </div>
            </div>
          )}

          {/* Main Login Card Container */}
          <div className="w-full bg-v5-surface rounded-2xl p-6 shadow-md border border-v5-line/60">
            <form
              className="flex flex-col gap-4"
              id="loginForm"
              onSubmit={(e) => {
                e.preventDefault();
                handleLogin();
              }}
            >
              {/* Username Field */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-xs text-v5-ink flex items-center justify-between" htmlFor="usernameInput">
                  <span className="font-bold">Mã cán bộ / Tên đăng nhập</span>
                </label>
                <div className="relative flex items-center">
                  <V5Icon name="badge" className="absolute left-3 text-v5-muted text-[18px] pointer-events-none" />
                  <input
                    id="usernameInput"
                    type="text"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="VD: hqtl001 hoặc cb012..."
                    className="w-full h-11 pl-10 pr-3 rounded-lg bg-v5-bg text-sm text-v5-ink placeholder:text-v5-muted/70 outline-none border border-v5-line focus:border-v5-accent focus:bg-v5-surface focus:ring-1 focus:ring-v5-accent transition-fast"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-xs text-v5-ink font-bold" htmlFor="passwordInput">
                    Mật khẩu bảo mật
                  </label>
                </div>
                <div className="relative flex items-center">
                  <V5Icon name="key" className="absolute left-3 text-v5-muted text-[18px] pointer-events-none" />
                  <input
                    id="passwordInput"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full h-11 pl-10 pr-10 rounded-lg bg-v5-bg text-sm text-v5-ink placeholder:text-v5-muted/70 outline-none border border-v5-line focus:border-v5-accent focus:bg-v5-surface focus:ring-1 focus:ring-v5-accent transition-fast"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Hiển thị mật khẩu"
                    className="absolute right-2.5 p-1 text-v5-muted hover:text-v5-ink flex items-center justify-center rounded"
                  >
                    <V5Icon
                      name={showPassword ? "visibility_off" : "visibility"}
                      className="text-[18px]"
                    />
                  </button>
                </div>
              </div>

              {/* Checkbox: Remember Session */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(e) => setRememberSession(e.target.checked)}
                  className="w-4 h-4 rounded text-v5-accent focus:ring-0 cursor-pointer accent-v5-accent"
                />
                <span className="text-xs text-v5-muted">
                  Ghi nhớ phiên làm việc trên thiết bị công vụ này
                </span>
              </label>

              {/* Primary Action Button */}
              <button
                type="submit"
                id="submitBtn"
                disabled={loading}
                className="w-full h-11 bg-v5-accent hover:bg-v5-accent/90 text-white rounded-lg font-semibold text-sm flex items-center justify-center gap-2 shadow-md active-press transition-fast font-bold disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <>
                    <V5Icon name="progress_activity" className="animate-spin text-[18px]" />
                    <span>Đang xác thực bảo mật...</span>
                  </>
                ) : (
                  <>
                    <V5Icon name="login" className="text-[18px]" />
                    <span>Đăng nhập hệ thống</span>
                  </>
                )}
              </button>
            </form>

            <div className="mt-4 rounded-lg border border-v5-line bg-v5-bg px-3 py-2.5 text-[11px] leading-relaxed text-v5-muted">
              <strong className="text-v5-ink">Quên mật khẩu hoặc chưa đăng nhập được?</strong>{" "}
              Hỗ trợ nhập mã linh hoạt (ví dụ <code className="font-mono text-v5-ink">hqtl001</code>,{" "}
              <code className="font-mono text-v5-ink">CB-012</code>). Nếu sai quá 10 lần tài khoản tạm khóa 10 phút — vui lòng liên hệ{" "}
              <span className="font-semibold text-v5-ink">Tổ CNTT Chi cục</span> để được cấp lại mật khẩu.
            </div>
          </div>

          {/* Compliance & Security Footer */}
          <footer className="text-center flex flex-col items-center gap-1 pt-1">
            <div className="inline-flex items-center gap-1.5 text-v5-muted">
              <V5Icon name="terminal" className="text-[13px]" />
              <span className="text-[11px] font-mono">Hệ thống Điều hành Tác nghiệp · HQTL 2026</span>
            </div>
            <p className="text-[11px] text-v5-muted">
              Hải quan cửa khẩu Quốc tế Tà Lùng • Tỉnh Cao Bằng
            </p>
          </footer>
        </div>
      </section>
    </div>
  );
}
