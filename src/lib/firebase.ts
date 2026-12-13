import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = initializeFirestore(
  app,
  { experimentalForceLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.addScope('email');
googleAuthProvider.addScope('profile');
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function formatFirebaseErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/network-request-failed') {
    return 'Tidak dapat terhubung ke server Google. Periksa koneksi internet Anda lalu coba lagi.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup login Google diblokir oleh browser. Izinkan popup atau buka aplikasi di tab baru untuk melanjutkan.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Jendela login Google ditutup sebelum proses selesai. Silakan coba masuk kembali.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Permintaan login Google sebelumnya dibatalkan. Silakan klik tombol masuk sekali lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain aplikasi belum terdaftar di Authorized Domains Firebase Authentication.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Metode login Google belum diaktifkan pada proyek Firebase Authentication.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return 'Browser atau mode privasi memblokir penyimpanan popup di dalam frame. Buka aplikasi di tab baru untuk masuk dengan Google.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun Google ini dinonaktifkan pada layanan autentikasi.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Email ini sudah terdaftar dengan metode masuk berbeda.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Email atau kata sandi tidak sesuai. Pastikan akun sudah terdaftar di Firebase Authentication atau gunakan tombol Masuk dengan Google.';
  }
  if (code === 'auth/user-not-found') {
    return 'Akun email belum terdaftar pada autentikasi email/kata sandi. Gunakan Masuk dengan Google atau daftarkan akun di Firebase Console.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format alamat email tidak valid.';
  }
  if (code === 'auth/weak-password') {
    return 'Kata sandi baru terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Demi keamanan, silakan keluar lalu masuk kembali sebelum mengganti kata sandi.';
  }
  if (code === 'auth/internal-error' || code === 'auth/timeout') {
    return 'Terjadi gangguan sementara saat menghubungi layanan autentikasi. Silakan coba lagi atau buka di tab baru.';
  }

  let raw = err instanceof Error ? err.message : String(err || '');
  try {
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string') {
        raw = parsed.error;
      }
    }
  } catch {
    // keep raw string
  }

  const lower = raw.toLowerCase();
  if (lower.includes('client is offline') || lower.includes('unavailable')) {
    return 'Koneksi ke database Firestore sedang terhambat atau offline. Periksa jaringan Anda lalu coba lagi.';
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'Akses ditolak oleh aturan keamanan database. Pastikan email Google terverifikasi dan sesuai hak akses.';
  }

  return raw || 'Gagal masuk dengan akun Google. Silakan coba lagi.';
}

export async function reconnectFirestore(): Promise<void> {
  try {
    await enableNetwork(db);
  } catch {
    // ignore enableNetwork errors
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      await reconnectFirestore();
      await new Promise((r) => setTimeout(r, 800));
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}

void testConnection();
