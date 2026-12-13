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
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5EF] dark:bg-[#0E1618]">
        <p className="text-sm text-[#485659] dark:text-[#BCC7C9]">
          Memverifikasi sesi workspace...
        </p>
      </div>
    );
  }

  if (!appUser || !isAuthorizedAdminUser(appUser)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F5EF] px-4 py-10 dark:bg-[#0E1618]">
        <div className="w-full max-w-md rounded-xl border border-[#E2DDD1] bg-white p-7 space-y-5 shadow-xs dark:border-[#243438] dark:bg-[#152124]">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[#1E5657] uppercase dark:text-[#7BC0C2]">
              BUMB RENTAL MANAGEMENT
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-[#131F22] dark:text-[#F2F0EA]">
              Akses Workspace Pengelola
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#485659] dark:text-[#BCC7C9]">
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

          <div className="space-y-2 border-t border-[#E2DDD1] pt-3 dark:border-[#243438]">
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
      items: [{ key: 'finance', label: 'Keuangan & Kas', icon: Wallet }],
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
    analytics: 'Dashboard & Analitik',
    procurement: 'Pengadaan',
    suppliers: 'Pemasok',
    sop: 'SOP & Regulasi',
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#182326] text-[#F2F0EA] dark:bg-[#0D1416]">
      <div className="p-5 space-y-6 overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-lg font-bold tracking-[0.06em] text-white">
              BUMB RENTAL
            </p>
            <p className="text-[10px] font-semibold tracking-[0.14em] text-[#8B9A9D] uppercase">
              Management System
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded p-1 text-[#B8C3C5] hover:bg-[#213034]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-5">
          {navGroups.map((grp) => (
            <div key={grp.group} className="space-y-1">
              <p className="px-2.5 text-[10px] font-semibold tracking-[0.14em] text-[#8B9A9D] uppercase">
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
                        ? 'bg-[#356F70] text-white'
                        : 'text-[#C8D1D3] hover:bg-[#213034] hover:text-white'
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
                            : 'bg-[#26383D] text-[#D8C6A2]'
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

      {/* Bottom Workspace Pill — Figma Page 16 */}
      <div className="border-t border-[#263539] p-4 space-y-3">
        <div className="flex items-center gap-3 rounded-lg bg-[#213034] p-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#356F70] text-xs font-bold text-white">
            BR
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">Tim BUMB RENTAL</p>
            <p className="truncate text-[11px] text-[#8B9A9D]">
              {appUser.role === 'ADMIN' ? 'Admin workspace' : 'Staff workspace'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToCatalog}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#2F4247] py-2 text-xs font-medium text-[#C8D1D3] hover:bg-[#213034] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Lihat Website Pelanggan
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F2EC] text-[#182326] dark:bg-[#10181A] dark:text-[#F2F0EA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#263539]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 h-full">{sidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header — Figma Page 16 */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E2DDD1] bg-white px-4 sm:px-6 lg:px-8 dark:border-[#263539] dark:bg-[#162124]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 hover:bg-[#EFECE3] dark:hover:bg-[#1D2B2E]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs sm:text-sm text-[#6C7B7E] truncate dark:text-[#8B9A9D]">
              <span>BUMB Rental</span>
              <span className="mx-1.5">/</span>
              <span className="font-semibold text-[#182326] dark:text-[#F2F0EA]">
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
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C7B7E]" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Cari penyewaan, barang, pelanggan…"
                className="h-9 w-full rounded-lg border border-[#E2DDD1] bg-[#F4F2EC] pl-9 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-[#356F70] dark:border-[#263539] dark:bg-[#1D2B2E]"
              />
              {globalSearch ? (
                <button
                  type="button"
                  aria-label="Bersihkan pencarian"
                  onClick={() => setGlobalSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C7B7E] hover:text-[#182326] cursor-pointer dark:hover:text-[#F2F0EA]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </form>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Ubah tema"
              className="rounded-lg border border-[#E2DDD1] p-2 hover:bg-[#EFECE3] cursor-pointer dark:border-[#263539] dark:hover:bg-[#1D2B2E]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-[#E2DDD1] px-3 py-1.5 text-xs dark:border-[#263539]">
              <span className="font-semibold">{appUser.fullName}</span>
              <span className="text-[#6C7B7E] dark:text-[#8B9A9D]">· {appUser.role}</span>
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
