import * as React from 'react';
import { ExternalLink, LogIn, RefreshCw, ShieldCheck, ShoppingBag } from 'lucide-react';
import { type AppUser, useAuth } from '../../context/AuthContext.tsx';
import { formatFirebaseErrorMessage } from '../../lib/firebase.ts';
import { isAuthorizedAdminUser } from '../../types/bumb.ts';
import { Button } from '../ui/button.tsx';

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
    retryProfileSync,
  } = useAuth();
  const [tab, setTab] = React.useState<AuthPanelTab>(defaultTab);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [customerRoleBlocked, setCustomerRoleBlocked] = React.useState(false);
  const [popupBlocked, setPopupBlocked] = React.useState(false);

  React.useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const isAdminMode = tab === 'admin';
  const displayedError = error || authError;

  const switchTab = (next: AuthPanelTab) => {
    setError(null);
    clearAuthError();
    setCustomerRoleBlocked(false);
    setPopupBlocked(false);
    setTab(next);
  };

  const finishAuthSuccess = (user: AppUser | null) => {
    if (!user) {
      setError('Sesi Google tidak dapat diverifikasi. Silakan coba masuk kembali.');
      return;
    }
    if (isAdminMode && !isAuthorizedAdminUser(user)) {
      setCustomerRoleBlocked(true);
      setError(
        `Akun Google ${user.email} tidak memiliki izin Workspace Admin. Akses hanya diizinkan untuk atikasarisitinur@gmail.com dan teaterbuih19802@gmail.com.`
      );
      return;
    }
    onSuccess?.(user, tab);
  };

  const handleGoogleLogin = async () => {
    setError(null);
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

  const handleRetryProfileSync = async () => {
    setError(null);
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
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E2DDD1] bg-[#F7F5EF] p-1 dark:border-[#263539] dark:bg-[#1D2B2E]">
        <button
          type="button"
          onClick={() => switchTab('google')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'google'
              ? 'bg-[#1E5657] text-white dark:bg-[#4BA0A2]'
              : 'text-[#516063] hover:text-[#131F22] dark:text-[#B8C3C5] dark:hover:text-[#F2F0EA]'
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
              ? 'bg-[#1E5657] text-white dark:bg-[#4BA0A2]'
              : 'text-[#516063] hover:text-[#131F22] dark:text-[#B8C3C5] dark:hover:text-[#F2F0EA]'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Workspace Admin
        </button>
      </div>

      {displayedError ? (
        <div className="rounded-lg border border-[#E4BEBE] bg-[#F7E5E5] px-3.5 py-2.5 text-xs font-medium text-[#8B2B2B] space-y-2 dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
          <p>{displayedError}</p>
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
              Sinkronkan Ulang Akun ({firebaseUser.email})
            </Button>
          ) : null}
          {popupBlocked ? (
            inIframe ? (
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4CBB8] bg-white px-3 py-2 text-xs font-semibold text-[#131F22] hover:bg-[#F7F5EF] dark:border-[#34484D] dark:bg-[#182629] dark:text-[#F2F0EA]"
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
          <div className="rounded-lg border border-[#D8C39E] bg-[#F5ECD8]/65 p-3 text-xs text-[#6B4E1B] space-y-1 dark:border-[#68522B] dark:bg-[#3A2E19]/60 dark:text-[#EAD8B1]">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Akses Pengelola &amp; Admin BUMB RENTAL</span>
            </div>
            <p className="leading-relaxed">
              Workspace Admin dikunci khusus untuk akun Google resmi
              (<span className="font-semibold">atikasarisitinur@gmail.com</span> &amp;{' '}
              <span className="font-semibold">teaterbuih19802@gmail.com</span>) untuk membuka panel
              ERP, SCM, CRM, inventaris, dan persetujuan booking.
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

          {showAdminShortcutNote ? (
            <p className="text-[11px] text-[#6C7B7E] dark:text-[#8B9A9D]">
              Akun Google lain tetap dapat digunakan secara penuh melalui tab Portal Pelanggan
              untuk pengajuan sewa dan pelacakan booking.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
            Masuk dengan akun Google untuk verifikasi penyewa, mengirim permintaan booking,
            melacak tagihan, serta melihat riwayat sewa Anda.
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
    </div>
  );
}
