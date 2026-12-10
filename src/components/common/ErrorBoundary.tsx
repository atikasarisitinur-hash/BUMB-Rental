import * as React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '../ui/button.tsx';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    let rawMessage = error instanceof Error ? error.message : String(error);
    try {
      const parsed = JSON.parse(rawMessage);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          rawMessage =
            'Akses data tidak diizinkan. Pastikan Anda masuk dengan akun Google yang sesuai.';
        } else {
          rawMessage = parsed.error;
        }
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: rawMessage };
  }

  override componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('Uncaught application error:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F5EF] p-6 text-[#131F22] dark:bg-[#0E1618] dark:text-[#F2F0EA]">
          <div className="max-w-md w-full rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-4 shadow-sm dark:border-[#243438] dark:bg-[#152124]">
            <div className="flex items-center gap-2.5 text-[#8B2B2B] dark:text-[#F0AAAA]">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="font-display text-2xl font-semibold">Terjadi Kendala Aplikasi</h1>
            </div>
            <p className="text-sm text-[#485659] dark:text-[#BCC7C9] leading-relaxed">
              {this.state.message || 'Muat ulang halaman untuk melanjutkan sesi Anda.'}
            </p>
            <Button onClick={() => window.location.reload()} className="w-full">
              <RefreshCw className="h-4 w-4" />
              Muat Ulang Halaman
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
