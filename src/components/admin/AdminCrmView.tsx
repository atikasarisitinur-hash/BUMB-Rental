import * as React from 'react';
import { Edit3, MessageSquare, Plus, Search, Shield, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  formatDateID,
  formatIDR,
  getBookingStatusPresentation,
  getComplaintPriorityLabel,
  getComplaintStatusPresentation,
  getRentalStatusPresentation,
  toWhatsAppUrl,
} from '../../lib/utils.ts';
import { isAuthorizedAdminEmail } from '../../types/bumb.ts';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

export function AdminCrmView({
  externalSearch,
  onFeedback,
}: {
  externalSearch?: string;
  onFeedback: (fb: FeedbackModalState) => void;
}) {
  const { appUser } = useAuth();
  const isAdmin = appUser?.role === 'ADMIN';

  const [tab, setTab] = React.useState<'customers' | 'complaints' | 'users'>('customers');
  const [customers, setCustomers] = React.useState<any[]>([]);
  const [complaints, setComplaints] = React.useState<any[]>([]);
  const [systemUsers, setSystemUsers] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState(externalSearch || '');

  React.useEffect(() => {
    if (externalSearch !== undefined) {
      setSearch(externalSearch);
    }
  }, [externalSearch]);

  // Customer detail modal
  const [detail, setDetail] = React.useState<any>(null);

  // Add / Edit customer modal
  const [addOpen, setAddOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<any | null>(null);
  const [newCust, setNewCust] = React.useState({
    fullName: '',
    phone: '',
    email: '',
    organizationName: '',
    address: '',
  });

  // Complaint follow-up modal
  const [editingComplaint, setEditingComplaint] = React.useState<any | null>(null);
  const [complaintEditForm, setComplaintEditForm] = React.useState({
    status: 'IN_PROGRESS',
    resolutionNotes: '',
  });

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, cmpRes] = await Promise.all([
        apiFetch<{ customers: any[] }>('/api/admin/customers'),
        apiFetch<{ complaints: any[] }>('/api/admin/complaints'),
      ]);
      setCustomers(cRes.customers);
      setComplaints(cmpRes.complaints);

      if (isAdmin) {
        const uRes = await apiFetch<{ users: any[] }>('/api/admin/users');
        setSystemUsers(uRes.users);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCustomerDetail = async (id: number) => {
    try {
      const res = await apiFetch(`/api/admin/customers/${id}`);
      setDetail(res);
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'CRM / GAGAL',
        title: 'Gagal memuat detail pelanggan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setNewCust({
      fullName: '',
      phone: '',
      email: '',
      organizationName: '',
      address: '',
    });
    setAddOpen(true);
  };

  const openEditCustomer = (c: any) => {
    setEditingCustomer(c);
    setNewCust({
      fullName: c.fullName || '',
      phone: c.phone || '',
      email: c.email || '',
      organizationName: c.organizationName || '',
      address: c.address || '',
    });
    setAddOpen(true);
  };

  const submitAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCustomer) {
        await apiFetch(`/api/admin/customers/${editingCustomer.id}`, {
          method: 'PATCH',
          body: JSON.stringify(newCust),
        });
      } else {
        await apiFetch('/api/admin/customers', {
          method: 'POST',
          body: JSON.stringify(newCust),
        });
      }
      setAddOpen(false);
      setEditingCustomer(null);
      setNewCust({
        fullName: '',
        phone: '',
        email: '',
        organizationName: '',
        address: '',
      });
      await loadAll();
      if (detail?.customer?.id === editingCustomer?.id) {
        await openCustomerDetail(editingCustomer.id);
      }
      onFeedback({
        open: true,
        kicker: 'CRM / TERSIMPAN',
        title: editingCustomer ? 'Data pelanggan diperbarui' : 'Pelanggan baru ditambahkan',
        description: editingCustomer
          ? 'Informasi kontak dan profil pelanggan telah diperbarui.'
          : 'Data pelanggan kini tersedia untuk pemilihan transaksi rental.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'CRM / GAGAL',
        title: 'Gagal menyimpan pelanggan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const updateComplaint = async (id: number, status: string, resolutionNotes?: string) => {
    try {
      await apiFetch(`/api/admin/complaints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNotes }),
      });
      setEditingComplaint(null);
      await loadAll();
      const statusInfo = getComplaintStatusPresentation(status);
      onFeedback({
        open: true,
        kicker: 'CRM / LAYANAN PELANGGAN',
        title: 'Status keluhan diperbarui',
        description: `Tiket keluhan kini berstatus ${statusInfo.label}.`,
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'CRM / GAGAL',
        title: 'Gagal memperbarui keluhan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const changeUserRole = async (userId: number, role: string) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'AKSES / DIPERBARUI',
        title: 'Hak akses pengguna diperbarui',
        description: `Role pengguna telah diubah menjadi ${role}.`,
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'AKSES / GAGAL',
        title: 'Gagal mengubah role',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.organizationName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            CRM / Hubungan Pelanggan &amp; Layanan
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Pelanggan</h1>
        </div>
        {tab === 'customers' ? (
          <Button onClick={openAddCustomer}>
            <Plus className="h-4 w-4" />
            Tambah pelanggan
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 w-fit rounded-lg border border-[#E5DFF2] bg-white/95 p-1 backdrop-blur-sm dark:border-[#2D3049] dark:bg-[#181A2A]">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'customers'
                ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Direktori pelanggan
          </button>
          <button
            type="button"
            onClick={() => setTab('complaints')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'complaints'
                ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Keluhan &amp; layanan ({complaints.length})
          </button>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'users'
                  ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                  : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Pengguna &amp; Akses
            </button>
          ) : null}
        </div>

        {tab === 'customers' ? (
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C6B84] dark:text-[#9190AB]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, telepon, organisasi..."
              className="pl-9"
            />
          </div>
        ) : null}
      </div>

      {/* Direktori Pelanggan */}
      {tab === 'customers' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                <tr>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-5 py-3">Kontak</th>
                  <th className="px-5 py-3">Organisasi</th>
                  <th className="px-5 py-3 text-right">Total Penyewaan</th>
                  <th className="px-5 py-3 text-right">Total Belanja</th>
                  <th className="px-5 py-3">Terakhir Sewa</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6C6B84] dark:text-[#9190AB]">
                      Memuat pelanggan...
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => (
                    <tr
                      key={c.id}
                      className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#212438]/60"
                    >
                      <td className="px-5 py-3.5 font-semibold">{c.fullName}</td>
                      <td className="px-5 py-3.5 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular">{c.phone}</span>
                          {toWhatsAppUrl(c.phone) ? (
                            <a
                              href={toWhatsAppUrl(c.phone) ?? undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-[#4A497A] hover:underline dark:text-[#B9B4F4]"
                            >
                              WA ↗
                            </a>
                          ) : null}
                        </div>
                        {c.email ? (
                          <p className="text-[#6C6B84] dark:text-[#9190AB]">{c.email}</p>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-xs">{c.organizationName || '-'}</td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular">
                        {c.totalBookings}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                        {formatIDR(c.totalSpent)}
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums">
                        {formatDateID(c.lastRentalDate)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditCustomer(c)}
                            title="Edit data pelanggan"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openCustomerDetail(c.id)}
                          >
                            Lihat
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Keluhan Pelanggan */}
      {tab === 'complaints' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
            {complaints.length === 0 ? (
              <p className="p-6 text-xs text-[#6C6B84] dark:text-[#9190AB]">Belum ada keluhan pelanggan.</p>
            ) : (
              complaints.map((cp) => {
                const cst = getComplaintStatusPresentation(cp.status);
                return (
                  <div
                    key={cp.id}
                    className="p-5 flex flex-wrap items-start justify-between gap-4"
                  >
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono-tabular font-bold">
                          {cp.complaintCode}
                        </span>
                        <span>· {cp.customerName}</span>
                        <span className="text-[#6C6B84] dark:text-[#9190AB]">({cp.customerPhone})</span>
                        <span className="rounded border border-[#DCD6EC] px-1.5 py-0.5 font-semibold dark:border-[#323654]">
                          Prioritas {getComplaintPriorityLabel(cp.priority)}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${cst.classes}`}
                        >
                          {cst.label}
                        </span>
                      </div>
                      <p className="font-semibold text-sm">{cp.subject}</p>
                      <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                        {cp.description}
                      </p>
                      {cp.resolutionNotes ? (
                        <p className="text-xs text-[#4A497A] dark:text-[#B9B4F4]">
                          Tindak lanjut: {cp.resolutionNotes}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingComplaint(cp);
                          setComplaintEditForm({
                            status: cp.status || 'IN_PROGRESS',
                            resolutionNotes: cp.resolutionNotes || '',
                          });
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Tindak Lanjut
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* RBAC Users Management (ADMIN only) */}
      {tab === 'users' && isAdmin && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#DFBCEF] bg-[#FAF0F6]/85 px-4 py-3 text-xs text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B]/75 dark:text-[#DFBCEF]">
            Akses Workspace Admin dikunci khusus untuk{' '}
            <span className="font-semibold">atikasarisitinur@gmail.com</span>,{' '}
            <span className="font-semibold">teaterbuih19802@gmail.com</span>, dan{' '}
            <span className="font-semibold">aksespaknana@gmail.com</span> (Pak Nana). Semua akun lain
            otomatis berstatus Pelanggan (CUSTOMER).
          </div>
          <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                  <tr>
                    <th className="px-5 py-3">Nama Pengguna</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Status Akses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                  {systemUsers.map((u) => {
                    const allowedAdmin = isAuthorizedAdminEmail(u.email);
                    return (
                      <tr key={u.id}>
                        <td className="px-5 py-3.5 font-semibold">{u.fullName}</td>
                        <td className="px-5 py-3.5 text-xs">{u.email}</td>
                        <td className="px-5 py-3.5">
                          {allowedAdmin ? (
                            <span className="inline-flex items-center rounded-md border border-[#D5CCF0] bg-[#EFE8FB] px-2.5 py-1 text-xs font-semibold text-[#4A497A] dark:border-[#3C4063] dark:bg-[#1F213B] dark:text-[#B9B4F4]">
                              ADMIN RESMI
                            </span>
                          ) : u.role !== 'CUSTOMER' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => changeUserRole(u.id, 'CUSTOMER')}
                            >
                              Cabut ke CUSTOMER
                            </Button>
                          ) : (
                            <span className="inline-flex items-center rounded-md border border-[#E5DFF2] bg-[#F8F5FC] px-2.5 py-1 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                              CUSTOMER
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) setEditingCustomer(null);
        }}
      >
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              CRM / {editingCustomer ? 'UBAH PROFIL PELANGGAN' : 'PELANGGAN BARU'}
            </p>
            <DialogTitle>
              {editingCustomer ? 'Edit Data Pelanggan' : 'Tambah Data Pelanggan'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitAddCustomer} className="mt-4 space-y-3.5">
            <Input
              required
              placeholder="Nama lengkap *"
              value={newCust.fullName}
              onChange={(e) => setNewCust({ ...newCust, fullName: e.target.value })}
            />
            <Input
              required
              placeholder="Nomor WhatsApp *"
              value={newCust.phone}
              onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
            />
            <Input
              type="email"
              placeholder="Email"
              value={newCust.email}
              onChange={(e) => setNewCust({ ...newCust, email: e.target.value })}
            />
            <Input
              placeholder="Organisasi / Komunitas"
              value={newCust.organizationName}
              onChange={(e) =>
                setNewCust({ ...newCust, organizationName: e.target.value })
              }
            />
            <Textarea
              placeholder="Alamat lengkap..."
              value={newCust.address}
              onChange={(e) => setNewCust({ ...newCust, address: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                Batal
              </Button>
              <Button type="submit">
                {editingCustomer ? 'Simpan perubahan' : 'Simpan pelanggan'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Detail Modal */}
      <Dialog open={Boolean(detail)} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              CRM / PROFIL PELANGGAN
            </p>
            <DialogTitle>{detail?.customer?.fullName}</DialogTitle>
          </DialogHeader>
          {detail ? (
            <div className="mt-4 space-y-5 text-sm">
              <div className="rounded-lg bg-[#F6F2FC] p-4 grid grid-cols-2 gap-3 text-xs dark:bg-[#212438]">
                <div>
                  <span className="text-[#6C6B84] dark:text-[#9190AB]">Telepon: </span>
                  <span className="font-mono-tabular font-semibold">
                    {detail.customer.phone}
                  </span>
                  {toWhatsAppUrl(detail.customer.phone) ? (
                    <a
                      href={toWhatsAppUrl(detail.customer.phone) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 font-semibold text-[#4A497A] hover:underline dark:text-[#B9B4F4]"
                    >
                      Hubungi via WhatsApp ↗
                    </a>
                  ) : null}
                </div>
                <div>
                  <span className="text-[#6C6B84] dark:text-[#9190AB]">Organisasi: </span>
                  <span className="font-semibold">
                    {detail.customer.organizationName || '-'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[#6C6B84] dark:text-[#9190AB]">Alamat: </span>
                  <span>{detail.customer.address || '-'}</span>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-[#6C6B84] dark:text-[#9190AB]">
                  Riwayat Transaksi Sewa ({detail.rentals?.length || 0})
                </p>
                {detail.rentals?.length === 0 ? (
                  <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Belum ada transaksi sewa.</p>
                ) : (
                  <div className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                    {detail.rentals.map((r: any) => {
                      const rst = getRentalStatusPresentation(r.status);
                      return (
                        <div key={r.id} className="py-2 flex justify-between text-xs">
                          <span className="font-mono-tabular font-semibold">
                            {r.rentalCode} · {formatDateID(r.startDate)}
                          </span>
                          <span>
                            {formatIDR(r.totalAmount)} ·{' '}
                            <span className="font-semibold">{rst.label}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-[#6C6B84] dark:text-[#9190AB]">
                  Riwayat Penyewaan ({detail.bookings?.length || 0})
                </p>
                <div className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                  {detail.bookings?.map((b: any) => {
                    const bst = getBookingStatusPresentation(b.status);
                    return (
                      <div key={b.id} className="py-2 flex justify-between text-xs">
                        <span className="font-mono-tabular font-semibold">
                          {b.bookingCode}
                        </span>
                        <span>{bst.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Complaint Follow-Up Modal */}
      <Dialog
        open={Boolean(editingComplaint)}
        onOpenChange={(open) => {
          if (!open) setEditingComplaint(null);
        }}
      >
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              CRM / TINDAK LANJUT KELUHAN
            </p>
            <DialogTitle>{editingComplaint?.complaintCode}</DialogTitle>
          </DialogHeader>
          {editingComplaint ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateComplaint(
                  editingComplaint.id,
                  complaintEditForm.status,
                  complaintEditForm.resolutionNotes.trim() || undefined
                );
              }}
              className="mt-4 space-y-3.5"
            >
              <div className="rounded-lg bg-[#F6F2FC] p-3 text-xs dark:bg-[#212438]">
                <p className="font-semibold">{editingComplaint.subject}</p>
                <p className="mt-1 text-[#4D4C66] dark:text-[#C2C0D6]">
                  {editingComplaint.description}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Status Penanganan</label>
                <select
                  value={complaintEditForm.status}
                  onChange={(e) =>
                    setComplaintEditForm({ ...complaintEditForm, status: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  <option value="OPEN">Terbuka</option>
                  <option value="IN_PROGRESS">Sedang Ditangani</option>
                  <option value="RESOLVED">Terselesaikan</option>
                  <option value="CLOSED">Ditutup</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Catatan Tindak Lanjut untuk Pelanggan
                </label>
                <Textarea
                  value={complaintEditForm.resolutionNotes}
                  onChange={(e) =>
                    setComplaintEditForm({
                      ...complaintEditForm,
                      resolutionNotes: e.target.value,
                    })
                  }
                  placeholder="Tulis solusi atau konfirmasi penanganan agar terbaca di halaman Akun Pelanggan..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setEditingComplaint(null)}
                >
                  Batal
                </Button>
                <Button type="submit">Simpan tindak lanjut</Button>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
