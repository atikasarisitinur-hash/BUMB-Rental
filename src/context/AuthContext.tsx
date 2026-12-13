import * as React from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  auth,
  formatFirebaseErrorMessage,
  googleAuthProvider,
} from '../lib/firebase.ts';
import { syncFirebaseUserProfile } from '../lib/firestoreStore.ts';
import type { AppUser } from '../types/bumb.ts';

export type { AppUser };

interface AuthContextValue {
  firebaseUser: User | null;
  appUser: AppUser | null;
  idToken: string | null;
  loading: boolean;
  authError: string | null;
  inIframe: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<AppUser | null>;
  signInWithGoogleRedirect: () => Promise<void>;
  signInWithEmailPassword: (email: string, password: string) => Promise<AppUser | null>;
  registerWithEmailPassword: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updateUserPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  resendEmailVerification: () => Promise<void>;
  retryProfileSync: () => Promise<AppUser | null>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

function detectInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = React.useState<User | null>(null);
  const [appUser, setAppUser] = React.useState<AppUser | null>(null);
  const [idToken, setIdToken] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [darkMode, setDarkMode] = React.useState<boolean>(() => {
    try {
      return window.localStorage.getItem('bumb_dark_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [inIframe] = React.useState<boolean>(() => detectInIframe());
  const signInInFlightRef = React.useRef<Promise<AppUser | null> | null>(null);

  React.useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('bumb_dark_mode', String(darkMode));
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const syncUser = React.useCallback(
    async (user: User | null, strict = false): Promise<AppUser | null> => {
      if (!user) {
        setIdToken(null);
        setAppUser(null);
        setAuthError(null);
        return null;
      }

      if (!user.emailVerified) {
        const unverifiedMsg =
          'Email akun belum terverifikasi. Cek kotak masuk Anda untuk link verifikasi atau gunakan Masuk dengan Google.';
        setAuthError(unverifiedMsg);
        if (strict) {
          throw new Error(unverifiedMsg);
        }
        setAppUser(null);
        return null;
      }

      try {
        const token = await user.getIdToken();
        setIdToken(token);
      } catch (err) {
        if (strict) {
          throw new Error(formatFirebaseErrorMessage(err));
        }
        setIdToken(null);
      }

      try {
        const profile = await syncFirebaseUserProfile(user);
        setAppUser(profile);
        setAuthError(null);
        return profile;
      } catch (err) {
        const friendly = formatFirebaseErrorMessage(err);
        setAuthError(friendly);
        if (strict) {
          throw new Error(friendly);
        }
        console.error('Gagal sinkronisasi profil pengguna:', err);
        setAppUser(null);
        return null;
      }
    },
    []
  );

  React.useEffect(() => {
    let active = true;

    void getRedirectResult(auth)
      .then(async (res) => {
        if (!active || !res?.user) return;
        setFirebaseUser(res.user);
        await syncUser(res.user, false);
      })
      .catch((err) => {
        if (!active) return;
        const code = (err as { code?: string })?.code;
        if (code && code !== 'auth/no-auth-event') {
          setAuthError(formatFirebaseErrorMessage(err));
        }
      });

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      try {
        await syncUser(user, false);
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [syncUser]);

  const signInWithGoogle = async (): Promise<AppUser | null> => {
    if (signInInFlightRef.current) {
      return signInInFlightRef.current;
    }

    const run = (async () => {
      setAuthError(null);
      const result = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(result.user);
      return await syncUser(result.user, true);
    })().finally(() => {
      signInInFlightRef.current = null;
    });

    signInInFlightRef.current = run;
    return run;
  };

  const signInWithGoogleRedirect = async (): Promise<void> => {
    setAuthError(null);
    await signInWithRedirect(auth, googleAuthProvider);
  };

  const signInWithEmailPassword = async (
    email: string,
    password: string
  ): Promise<AppUser | null> => {
    setAuthError(null);
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    setFirebaseUser(result.user);
    return await syncUser(result.user, true);
  };

  const registerWithEmailPassword = async (
    fullName: string,
    email: string,
    password: string
  ): Promise<void> => {
    setAuthError(null);
    const cleanName = fullName.trim();
    if (!cleanName) {
      throw new Error('Nama lengkap wajib diisi.');
    }
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(result.user, { displayName: cleanName }).catch(() => {});
    await sendEmailVerification(result.user);
    setFirebaseUser(result.user);
    setAuthError(
      `Akun berhasil dibuat. Tautan verifikasi telah dikirim ke ${email.trim()}. Buka email Anda lalu klik "Saya Sudah Verifikasi Email".`
    );
  };

  const sendPasswordReset = async (email: string): Promise<void> => {
    setAuthError(null);
    await sendPasswordResetEmail(auth, email.trim());
  };

  const updateUserPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<void> => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('Tidak ada sesi pengguna email aktif.');
    }
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  };

  const resendEmailVerification = async (): Promise<void> => {
    const user = auth.currentUser;
    if (!user) throw new Error('Belum ada pengguna yang masuk.');
    await sendEmailVerification(user);
  };

  const retryProfileSync = async (): Promise<AppUser | null> => {
    const target = auth.currentUser || firebaseUser;
    if (!target) return null;
    setAuthError(null);
    await target.reload().catch(() => {});
    return await syncUser(target, true);
  };

  const logout = async () => {
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    setFirebaseUser(null);
    setIdToken(null);
    setAppUser(null);
    setAuthError(null);
  };

  const refreshUser = async () => {
    if (auth.currentUser) {
      await syncUser(auth.currentUser, false);
    }
  };

  const toggleDarkMode = () => setDarkMode((prev) => !prev);
  const clearAuthError = () => setAuthError(null);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        appUser,
        idToken,
        loading,
        authError,
        inIframe,
        darkMode,
        toggleDarkMode,
        clearAuthError,
        signInWithGoogle,
        signInWithGoogleRedirect,
        signInWithEmailPassword,
        registerWithEmailPassword,
        sendPasswordReset,
        updateUserPassword,
        resendEmailVerification,
        retryProfileSync,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
