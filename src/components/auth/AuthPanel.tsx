import * as React from 'react';
import {
  ExternalLink,
  KeyRound,
  LogIn,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
} from 'lucide-react';
import { type AppUser, useAuth } from '../../context/AuthContext.tsx';
import { formatFirebaseErrorMessage } from '../../lib/firebase.ts';
import { isAuthorizedAdminUser } from '../../types/bumb.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

export type AuthPanelTab = 'google' | 'admin';

interface AuthPanelProps {
  defaultTab?: AuthPanelTab;
  onSuccess?: (user: AppUser | null, selectedMode: AuthPanelTab) => void;
  onFallbackToCustomer?: () => void;
  showAdminShortcutNote?: boolean;
}

export function AuthPanel({
  defaultTab = 'google',
  onSuccess,
  onFallbackToCustomer,
  showAdminShortcutNote = false,
}: AuthPanelProps) {
  const {
    firebaseUser,
    appUser,
    authError,
    inIframe,
    clearAuthError,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signInWithEmailPassword,
    registerWithEmailPassword,
    sendPasswordReset,
    resendEmailVerification,
    retryProfileSync,
  } = useAuth();
  const [tab, setTab] = React.useState<AuthPanelTab>(defaultTab);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);
  const [customerRoleBlocked, setCustomerRoleBlocked] = React.useState(false);
  const [popupBlocked, setPopupBlocked] = React.useState(false);
  const [showEmailForm, setShowEmailForm] = React.useState(false);
  const [emailMode, setEmailMode] = React.useState<'login' | 'register'>('login');
  const [fullNameInput, setFullNameInput] = React.useState('');
  const [emailInput, setEmailInput] = React.useState('');
  const [passwordInput, setPasswordInput] = React.useState('');

  React.useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const isAdminMode = tab === 'admin';
  const displayedError = error || authError;

  const switchTab = (next: AuthPanelTab) => {
    setError(null);
    setInfoMsg(null);
    clearAuthError();
    setCustomerRoleBlocked(false);
    setPopupBlocked(false);
    setTab(next);
  };

  const finishAuthSuccess = (user: AppUser | null) => {
    if (!user) {
      setError('Sesi pengguna tidak dapat diverifikasi. Silakan coba masuk kembali.');
      return;
    }
    if (isAdminMode && !isAuthorizedAdminUser(user)) {
      setCustomerRoleBlocked(true);
      setError(
        `Akun ${user.email} tidak memiliki izin Workspace Admin. Akses admin hanya untuk atikasarisitinur@gmail.com, teaterbuih19802@gmail.com, dan aksespaknana@gmail.com.`
      );
      return;
    }
    onSuccess?.(user, tab);
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setInfoMsg(null);
    clearAuthError();
    setCustomerRoleBlocked(false);
    setPopupBlocked(false);
    setBusy(true);
    try {
      const user = await signInWithGoogle();
      finishAuthSuccess(user);
    } catch (err: any) {
      const code = err?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported' ||
        code === 'auth/internal-error'
      ) {
        setPopupBlocked(true);
      }
      setError(formatFirebaseErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passwordInput) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    setError(null);
    setInfoMsg(null);
    clearAuthError();
    setCustomerRoleBlocked(false);
    setBusy(true);
    try {
      if (!isAdminMode && emailMode === 'register') {
        if (passwordInput.length < 6) {
          setError('Kata sandi minimal 6 karakter.');
          setBusy(false);
          return;
        }
        await registerWithEmailPassword(fullNameInput, emailInput, passwordInput);
        setInfoMsg(
          `Akun terdaftar! Tautan verifikasi dikirim ke ${emailInput.trim()}. Cek kotak masuk Anda lalu klik "Saya Sudah Verifikasi Email".`
        );
      } else {
        const user = await signInWithEmailPassword(emailInput, passwordInput);
        finishAuthSuccess(user);
      }
    } catch (err: any) {
      setError(formatFirebaseErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    if (!emailInput.trim()) {
      setError('Masukkan alamat email terlebih dahulu untuk mengirim tautan reset kata sandi.');
      return;
    }
    setError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await sendPasswordReset(emailInput);
      setInfoMsg(
        `Tautan reset kata sandi telah dikirim ke ${emailInput.trim()}. Periksa kotak masuk atau folder spam.`
      );
    } catch (err: any) {
      setError(formatFirebaseErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryProfileSync = async () => {
    setError(null);
    setInfoMsg(null);
    clearAuthError();
    setCustomerRoleBlocked(false);
    setBusy(true);
    try {
      const user = await retryProfileSync();
      finishAuthSuccess(user);
    } catch (err: any) {
      setError(formatFirebaseErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRedirectLogin = async () => {
    setError(null);
    clearAuthError();
    setBusy(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err: any) {
      setError(formatFirebaseErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Portal Pelanggan vs Workspace Admin */}
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E5DFF2] bg-[#F6F2FC] p-1 dark:border-[#2D3049] dark:bg-[#212438]">
        <button
          type="button"
          onClick={() => switchTab('google')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'google'
              ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
              : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
          Portal Pelanggan
        </button>
        <button
          type="button"
          onClick={() => switchTab('admin')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'admin'
              ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
              : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Workspace Admin
        </button>
      </div>

      {infoMsg ? (
        <div className="rounded-lg border border-[#B6D7C9] bg-[#E3EFEA] px-3.5 py-2.5 text-xs font-medium text-[#1E5643] dark:border-[#295948] dark:bg-[#163128] dark:text-[#9FD8C0]">
          {infoMsg}
        </div>
      ) : null}

      {displayedError ? (
        <div className="rounded-lg border border-[#E4BEBE] bg-[#F7E5E5] px-3.5 py-2.5 text-xs font-medium text-[#8B2B2B] space-y-2 dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
          <p>{displayedError}</p>
          {firebaseUser && !firebaseUser.emailVerified ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="w-full"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await resendEmailVerification();
                  setInfoMsg(`Email verifikasi telah dikirim ke ${firebaseUser.email}.`);
                } catch (err) {
                  setError(formatFirebaseErrorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <MailCheck className="h-3.5 w-3.5" />
              Kirim Ulang Email Verifikasi
            </Button>
          ) : null}
          {firebaseUser && !appUser ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="w-full"
              disabled={busy}
              onClick={handleRetryProfileSync}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {firebaseUser.emailVerified
                ? `Sinkronkan Ulang Akun (${firebaseUser.email})`
                : 'Saya Sudah Verifikasi Email — Muat Ulang'}
            </Button>
          ) : null}
          {popupBlocked ? (
            inIframe ? (
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DCD6EC] bg-white px-3 py-2 text-xs font-semibold text-[#1D1F30] hover:bg-[#F6F2FC] dark:border-[#323654] dark:bg-[#212438] dark:text-[#F4F2FA]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka di Tab Baru untuk Masuk Google
              </a>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="w-full"
                disabled={busy}
                onClick={handleRedirectLogin}
              >
                <LogIn className="h-3.5 w-3.5" />
                Masuk via Redirect Google
              </Button>
            )
          ) : null}
          {displayedError.includes('Authorized Domains') ||
          displayedError.includes('auth/unauthorized-domain') ? (
            <div className="space-y-1.5 pt-1">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setShowEmailForm(true);
                  setError(null);
                  clearAuthError();
                }}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Gunakan Email &amp; Kata Sandi
              </Button>
              {inIframe ? (
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DCD6EC] bg-white px-3 py-2 text-xs font-semibold text-[#1D1F30] hover:bg-[#F6F2FC] dark:border-[#323654] dark:bg-[#212438] dark:text-[#F4F2FA]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Buka di Tab Baru
                </a>
              ) : null}
            </div>
          ) : null}
          {customerRoleBlocked && onFallbackToCustomer ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={onFallbackToCustomer}
            >
              Lanjutkan sebagai Pelanggan
            </Button>
          ) : null}
        </div>
      ) : null}

      {isAdminMode ? (
        <div className="space-y-3.5">
          <div className="rounded-lg border border-[#DFC7E8] bg-[#F7EEF9]/80 p-3 text-xs text-[#593973] space-y-1 dark:border-[#4B3969] dark:bg-[#281E3B]/75 dark:text-[#DFBCEF]">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Akses Penuh Pengelola BUMB RENTAL</span>
            </div>
            <p className="leading-relaxed">
              Workspace Admin resmi untuk{' '}
              <span className="font-semibold">atikasarisitinur@gmail.com</span>,{' '}
              <span className="font-semibold">teaterbuih19802@gmail.com</span>, dan{' '}
              <span className="font-semibold">aksespaknana@gmail.com</span> (Pak Nana).
            </p>
          </div>

          <Button className="w-full" onClick={handleGoogleLogin} disabled={busy}>
            <LogIn className="h-4 w-4" />
            {busy
              ? 'Menghubungkan Google...'
              : appUser
              ? 'Pilih / Ganti Akun Google Admin'
              : 'Masuk dengan Google Admin'}
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
            Masuk dengan akun Google untuk mengajukan penyewaan, melacak tagihan, dan melihat
            riwayat sewa Anda.
          </p>
          <Button className="w-full" onClick={handleGoogleLogin} disabled={busy}>
            <LogIn className="h-4 w-4" />
            {busy
              ? 'Menghubungkan Google...'
              : appUser
              ? 'Pilih / Ganti Akun Google'
              : 'Masuk dengan Google (Pelanggan)'}
          </Button>
          {appUser && onFallbackToCustomer ? (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={onFallbackToCustomer}
            >
              Lanjut ke Portal Pelanggan ({appUser.email})
            </Button>
          ) : null}
        </div>
      )}

      {/* Optional Email & Password Login / Registration Section */}
      <div className="border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
        <button
          type="button"
          onClick={() => {
            setShowEmailForm((prev) => !prev);
            setError(null);
            setInfoMsg(null);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {showEmailForm
            ? 'Tutup formulir Email & Kata Sandi'
            : isAdminMode
            ? 'Masuk menggunakan Email & Kata Sandi'
            : 'Masuk atau Daftar dengan Email & Kata Sandi'}
        </button>

        {showEmailForm ? (
          <form onSubmit={handleEmailPasswordSubmit} className="mt-3 space-y-2.5">
            {!isAdminMode ? (
              <div className="grid grid-cols-2 gap-1 rounded-md border border-[#E5DFF2] bg-[#F6F2FC] p-0.5 text-[11px] dark:border-[#2D3049] dark:bg-[#212438]">
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('login');
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className={`rounded py-1 font-semibold cursor-pointer ${
                    emailMode === 'login'
                      ? 'bg-white text-[#4A497A] shadow-xs dark:bg-[#181A2A] dark:text-[#B9B4F4]'
                      : 'text-[#6C6B84] dark:text-[#9190AB]'
                  }`}
                >
                  Masuk Akun
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('register');
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded py-1 font-semibold cursor-pointer ${
                    emailMode === 'register'
                      ? 'bg-white text-[#4A497A] shadow-xs dark:bg-[#181A2A] dark:text-[#B9B4F4]'
                      : 'text-[#6C6B84] dark:text-[#9190AB]'
                  }`}
                >
                  <UserPlus className="h-3 w-3" />
                  Daftar Baru
                </button>
              </div>
            ) : null}

            {!isAdminMode && emailMode === 'register' ? (
              <Input
                type="text"
                required
                value={fullNameInput}
                onChange={(e) => setFullNameInput(e.target.value)}
                placeholder="Nama lengkap Anda"
              />
            ) : null}
            <Input
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder={
                isAdminMode
                  ? 'Alamat email (mis. aksespaknana@gmail.com)'
                  : 'Alamat email aktif Anda'
              }
            />
            <Input
              type="password"
              required
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder={
                !isAdminMode && emailMode === 'register'
                  ? 'Buat kata sandi (min. 6 karakter)'
                  : 'Kata sandi akun'
              }
            />
            <div className="flex items-center justify-between gap-2">
              <Button type="submit" size="sm" variant="secondary" className="flex-1" disabled={busy}>
                {!isAdminMode && emailMode === 'register'
                  ? 'Daftar & Kirim Verifikasi'
                  : 'Masuk Email & Sandi'}
              </Button>
              {emailMode === 'login' || isAdminMode ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetPassword}
                  className="text-[11px] font-semibold text-[#6C6B84] hover:text-[#4A497A] hover:underline cursor-pointer dark:text-[#9190AB] dark:hover:text-[#B9B4F4]"
                >
                  Lupa / Reset Sandi?
                </button>
              ) : null}
            </div>
          </form>
        ) : null}
      </div>

      {showAdminShortcutNote ? (
        <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
          Akun non-admin tetap dapat masuk melalui Portal Pelanggan untuk pengajuan sewa dan
          pelacakan tagihan.
        </p>
      ) : null}
    </div>
  );
}
