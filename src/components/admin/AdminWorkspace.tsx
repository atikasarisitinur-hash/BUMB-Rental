import * as React from 'react';
import {
  ArrowLeft,
  Boxes,
  CalendarClock,
  ClipboardCheck,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackagePlus,
  ScrollText,
  Search,
  Sun,
  TicketPercent,
  Truck,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { isAuthorizedAdminUser } from '../../types/bumb.ts';
import { AuthPanel } from '../auth/AuthPanel.tsx';
import { Button } from '../ui/button.tsx';
import { FeedbackModal, type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { AdminBookingsView } from './AdminBookingsView.tsx';
import { AdminCouponsView } from './AdminCouponsView.tsx';
import { AdminCrmView } from './AdminCrmView.tsx';
import { AdminDashboardView, type AdminSection } from './AdminDashboardView.tsx';
import { AdminFinanceView } from './AdminFinanceView.tsx';
import { AdminInventoryProductsView } from './AdminInventoryProductsView.tsx';
import { AdminRentalsView } from './AdminRentalsView.tsx';
import { AdminScmView } from './AdminScmView.tsx';
import { AdminSopView } from './AdminSopView.tsx';

const VALID_ADMIN_SECTIONS: AdminSection[] = [
  'dashboard',
  'bookings',
  'rentals',
  'returns',
  'inventory',
  'maintenance',
  'customers',
  'finance',
  'coupons',
  'analytics',
  'procurement',
  'suppliers',
  'sop',
];

export function AdminWorkspace({
  onBackToCatalog,
}: {
  onBackToCatalog: () => void;
}) {
  const { appUser, loading, darkMode, toggleDarkMode, logout } = useAuth();
  const { section: routeSection } = useParams<{ section?: string }>();
  const routerNavigate = useNavigate();

  const section: AdminSection = VALID_ADMIN_SECTIONS.includes(routeSection as AdminSection)
    ? (routeSection as AdminSection)
    : 'dashboard';

  const [selectedBookingId, setSelectedBookingId] = React.useState<number | undefined>(
    undefined
  );
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [globalSearch, setGlobalSearch] = React.useState('');
  const [sidebarCounts, setSidebarCounts] = React.useState<{
    pendingBookingsCount: number;
    returnScheduleCount: number;
    overdueRentalsCount: number;
    openComplaintsCount: number;
  } | null>(null);

  const [feedback, setFeedback] = React.useState<FeedbackModalState>({
    open: false,
    kicker: '',
    title: '',
    description: '',
  });

  React.useEffect(() => {
    if (!appUser || !isAuthorizedAdminUser(appUser)) return;
    let active = true;
    apiFetch<{
      pendingBookingsCount: number;
      returnScheduleCount: number;
      overdueRentalsCount: number;
      openComplaintsCount: number;
    }>('/api/admin/sidebar-counts')
      .then((res) => {
        if (active) setSidebarCounts(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [appUser, section]);

  const navigate = React.useCallback(
    (next: AdminSection, bookingId?: number) => {
      setSelectedBookingId(bookingId);
      setMobileMenuOpen(false);
      const target = next === 'dashboard' ? '/admin' : `/admin/${next}`;
      routerNavigate(target);
    },
    [routerNavigate]
  );

  // Auth & RBAC gate
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#FDF2F7] via-[#F4F6FD] to-[#EFFBF4] dark:bg-none dark:bg-[#11121D]">
        <p className="text-sm text-[#4D4C66] dark:text-[#C2C0D6]">
          Memverifikasi sesi workspace...
        </p>
      </div>
    );
  }

  if (!appUser || !isAuthorizedAdminUser(appUser)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-[#FDF2F7] via-[#F4F6FD] to-[#EFFBF4] px-4 py-10 dark:bg-none dark:bg-[#11121D]">
        <div className="w-full max-w-md rounded-xl border border-[#E5DFF2] bg-white/95 backdrop-blur-md p-7 space-y-5 shadow-xs dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              BUMB RENTAL MANAGEMENT
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
              Akses Workspace Pengelola
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
              {!appUser
                ? 'Workspace Admin hanya dapat diakses menggunakan akun Admin resmi (atikasarisitinur@gmail.com, teaterbuih19802@gmail.com, atau aksespaknana@gmail.com).'
                : `Akun aktif (${appUser.email}) tidak memiliki akses Workspace Admin. Masuk dengan atikasarisitinur@gmail.com, teaterbuih19802@gmail.com, atau aksespaknana@gmail.com, atau kembali ke Portal Pelanggan.`}
            </p>
          </div>

          <AuthPanel
            defaultTab="admin"
            showAdminShortcutNote
            onSuccess={(_user, selectedMode) => {
              if (selectedMode === 'google') {
                onBackToCatalog();
              }
            }}
            onFallbackToCustomer={onBackToCatalog}
          />

          <div className="space-y-2 border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
            {appUser ? (
              <Button variant="secondary" className="w-full" onClick={logout}>
                <LogOut className="h-4 w-4" />
                Keluar dari Akun ({appUser.email})
              </Button>
            ) : null}
            <Button variant="ghost" className="w-full" onClick={onBackToCatalog}>
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Katalog Pelanggan
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const navGroups: Array<{
    group: string;
    items: Array<{ key: AdminSection; label: string; icon: any }>;
  }> = [
    {
      group: 'WORKSPACE',
      items: [
        { key: 'dashboard', label: 'Dashboard & Analitik', icon: LayoutDashboard },
        { key: 'bookings', label: 'Pengajuan Sewa', icon: Inbox },
        { key: 'rentals', label: 'Rental aktif', icon: CalendarClock },
        { key: 'returns', label: 'Pengembalian', icon: ClipboardCheck },
      ],
    },
    {
      group: 'FINANCE',
      items: [
        { key: 'finance', label: 'Keuangan & Kas', icon: Wallet },
        { key: 'coupons', label: 'Kupon & Diskon', icon: TicketPercent },
      ],
    },
    {
      group: 'ASSET MANAGEMENT',
      items: [
        { key: 'inventory', label: 'Inventaris', icon: Boxes },
        { key: 'maintenance', label: 'Perawatan', icon: Wrench },
      ],
    },
    {
      group: 'RELATIONSHIP',
      items: [{ key: 'customers', label: 'Pelanggan', icon: Users }],
    },
    {
      group: 'SUPPLY CHAIN',
      items: [
        { key: 'procurement', label: 'Pengadaan', icon: PackagePlus },
        { key: 'suppliers', label: 'Pemasok', icon: Truck },
      ],
    },
    {
      group: 'REGULASI',
      items: [{ key: 'sop', label: 'SOP & Regulasi', icon: ScrollText }],
    },
  ];

  const sectionTitleMap: Record<AdminSection, string> = {
    dashboard: 'Dashboard & Analitik',
    bookings: 'Pengajuan Sewa',
    rentals: 'Rental aktif',
    returns: 'Pengembalian',
    inventory: 'Inventaris',
    maintenance: 'Perawatan',
    customers: 'Pelanggan',
    finance: 'Keuangan & Kas',
    coupons: 'Kupon & Diskon',
    analytics: 'Dashboard & Analitik',
    procurement: 'Pengadaan',
    suppliers: 'Pemasok',
    sop: 'SOP & Regulasi',
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#181A28] text-[#F4F2FA] dark:bg-[#0D0E18]">
      <div className="p-5 space-y-6 overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-lg font-bold tracking-[0.06em] text-white">
              BUMB RENTAL
            </p>
            <p className="text-[10px] font-semibold tracking-[0.14em] text-[#9190AB] uppercase">
              Management System
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded p-1 text-[#C2C0D6] hover:bg-[#222538]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-5">
          {navGroups.map((grp) => (
            <div key={grp.group} className="space-y-1">
              <p className="px-2.5 text-[10px] font-semibold tracking-[0.14em] text-[#9190AB] uppercase">
                {grp.group}
              </p>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active =
                  section === item.key ||
                  (item.key === 'dashboard' && section === 'analytics');
                const badgeCount =
                  item.key === 'bookings'
                    ? sidebarCounts?.pendingBookingsCount ?? 0
                    : item.key === 'returns'
                    ? sidebarCounts?.returnScheduleCount ?? 0
                    : item.key === 'customers'
                    ? sidebarCounts?.openComplaintsCount ?? 0
                    : 0;
                const isOverdueHighlight =
                  item.key === 'returns' && (sidebarCounts?.overdueRentalsCount ?? 0) > 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#4A497A] text-white'
                        : 'text-[#D2D0E6] hover:bg-[#222538] hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {badgeCount > 0 ? (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold ${
                          isOverdueHighlight
                            ? 'bg-[#8B2B2B] text-white'
                            : active
                            ? 'bg-white/20 text-white'
                            : 'bg-[#282B44] text-[#DFBCEF]'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Workspace Pill */}
      <div className="border-t border-[#2D3049] p-4 space-y-3">
        <div className="flex items-center gap-3 rounded-lg bg-[#222538] p-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#4A497A] text-xs font-bold text-white">
            BR
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">Tim BUMB RENTAL</p>
            <p className="truncate text-[11px] text-[#9190AB]">
              {appUser.role === 'ADMIN' ? 'Admin workspace' : 'Staff workspace'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToCatalog}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#323654] py-2 text-xs font-medium text-[#D2D0E6] hover:bg-[#222538] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Lihat Website Pelanggan
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-[#FDF2F7] via-[#F4F6FD] to-[#EFFBF4] text-[#1D1F30] dark:bg-none dark:bg-[#11121D] dark:text-[#F4F2FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#2D3049]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#181A28]/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 h-full">{sidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5DFF2] bg-[#FAF7FD]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8 dark:border-[#2D3049] dark:bg-[#151726]/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 hover:bg-[#F1ECF9] dark:hover:bg-[#212438]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs sm:text-sm text-[#6C6B84] truncate dark:text-[#9190AB]">
              <span>BUMB Rental</span>
              <span className="mx-1.5">/</span>
              <span className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                {sectionTitleMap[section]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = globalSearch.trim();
                const upper = q.toUpperCase();
                if (!q) return;
                if (upper.startsWith('BR-')) {
                  navigate('bookings');
                } else if (upper.startsWith('RN-')) {
                  navigate('rentals');
                } else if (upper.startsWith('PAY-') || upper.startsWith('EXP-')) {
                  navigate('finance');
                } else if (q.startsWith('08') || q.startsWith('+62') || q.includes('@')) {
                  navigate('customers');
                } else {
                  navigate('inventory');
                }
              }}
              className="hidden md:block relative w-64"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C6B84] dark:text-[#9190AB]" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Cari penyewaan, barang, pelanggan…"
                className="h-9 w-full rounded-lg border border-[#DCD6EC] bg-white/80 pl-9 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-[#4A497A] dark:border-[#2D3049] dark:bg-[#212438] dark:focus:ring-[#8E89E6]"
              />
              {globalSearch ? (
                <button
                  type="button"
                  aria-label="Bersihkan pencarian"
                  onClick={() => setGlobalSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C6B84] hover:text-[#1D1F30] cursor-pointer dark:text-[#9190AB] dark:hover:text-[#F4F2FA]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </form>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Ubah tema"
              className="rounded-lg border border-[#DCD6EC] bg-white/70 p-2 hover:bg-[#F1ECF9] cursor-pointer dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:bg-[#212438]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-[#DCD6EC] bg-white/70 px-3 py-1.5 text-xs dark:border-[#2D3049] dark:bg-[#181A2A]">
              <span className="font-semibold">{appUser.fullName}</span>
              <span className="text-[#6C6B84] dark:text-[#9190AB]">· {appUser.role}</span>
            </div>

            <Button variant="ghost" size="sm" onClick={logout} title="Keluar">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 xl:px-10 w-full">
          {(section === 'dashboard' || section === 'analytics') && (
            <AdminDashboardView
              onNavigate={navigate}
              scrollToAnalytics={section === 'analytics'}
            />
          )}
          {section === 'bookings' && (
            <AdminBookingsView
              initialBookingId={selectedBookingId}
              externalSearch={globalSearch}
              onFeedback={setFeedback}
              onOpenRentals={() => navigate('rentals')}
            />
          )}
          {section === 'rentals' && (
            <AdminRentalsView
              defaultTab="active"
              externalSearch={globalSearch}
              onFeedback={setFeedback}
            />
          )}
          {section === 'returns' && (
            <AdminRentalsView
              defaultTab="returns"
              externalSearch={globalSearch}
              onFeedback={setFeedback}
            />
          )}
          {section === 'inventory' && (
            <AdminInventoryProductsView
              externalSearch={globalSearch}
              onFeedback={setFeedback}
            />
          )}
          {section === 'maintenance' && (
            <AdminScmView defaultTab="maintenance" onFeedback={setFeedback} />
          )}
          {section === 'customers' && (
            <AdminCrmView externalSearch={globalSearch} onFeedback={setFeedback} />
          )}
          {section === 'finance' && (
            <AdminFinanceView
              externalSearch={globalSearch}
              onFeedback={setFeedback}
              onOpenAnalytics={() => navigate('analytics')}
            />
          )}
          {section === 'coupons' && (
            <AdminCouponsView
              externalSearch={globalSearch}
              onFeedback={setFeedback}
            />
          )}
          {section === 'procurement' && (
            <AdminScmView defaultTab="procurement" onFeedback={setFeedback} />
          )}
          {section === 'suppliers' && (
            <AdminScmView defaultTab="suppliers" onFeedback={setFeedback} />
          )}
          {section === 'sop' && <AdminSopView onFeedback={setFeedback} />}
        </main>
      </div>

      <FeedbackModal
        state={feedback}
        onClose={() => setFeedback((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
