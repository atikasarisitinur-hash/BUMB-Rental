import * as React from 'react';
import {
  Check,
  Copy,
  Edit3,
  Plus,
  Search,
  TicketPercent,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { formatDateID, formatIDR } from '../../lib/utils.ts';
import type { CouponDiscountType, DiscountCoupon } from '../../types/bumb.ts';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

interface AdminCouponsViewProps {
  externalSearch?: string;
  onFeedback: (fb: FeedbackModalState) => void;
}

interface CouponFormState {
  code: string;
  title: string;
  description: string;
  audienceNote: string;
  discountType: CouponDiscountType;
  discountValue: string;
  maxDiscountAmount: string;
  minSubtotal: string;
  maxUses: string;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
}

const EMPTY_FORM: CouponFormState = {
  code: '',
  title: '',
  description: '',
  audienceNote: 'Khusus sesama komunitas teater',
  discountType: 'PERCENT',
  discountValue: '20',
  maxDiscountAmount: '',
  minSubtotal: '0',
  maxUses: '',
  validFrom: '',
  validUntil: '',
  isActive: true,
};

export function AdminCouponsView({
  externalSearch,
  onFeedback,
}: AdminCouponsViewProps) {
  const [coupons, setCoupons] = React.useState<DiscountCoupon[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState(externalSearch || '');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'ACTIVE' | 'INACTIVE'>(
    'ALL'
  );
  const [copiedCode, setCopiedCode] = React.useState<string | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingCode, setEditingCode] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<CouponFormState>(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<DiscountCoupon | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    if (externalSearch !== undefined) {
      setSearch(externalSearch);
    }
  }, [externalSearch]);

  const loadCoupons = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ coupons: DiscountCoupon[] }>('/api/admin/coupons');
      setCoupons(res.coupons || []);
    } catch (err: any) {
      console.error(err);
      onFeedback({
        open: true,
        kicker: 'KUPON / GAGAL MEMUAT',
        title: 'Gagal memuat daftar kupon',
        description: err?.message || 'Silakan coba muat ulang halaman.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  React.useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedCode(code);
    window.setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 1600);
  };

  const openCreateModal = () => {
    setEditingCode(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (cp: DiscountCoupon) => {
    setEditingCode(cp.code);
    setForm({
      code: cp.code,
      title: cp.title,
      description: cp.description || '',
      audienceNote: cp.audienceNote || '',
      discountType: cp.discountType,
      discountValue: String(cp.discountValue),
      maxDiscountAmount:
        cp.maxDiscountAmount != null ? String(cp.maxDiscountAmount) : '',
      minSubtotal: String(cp.minSubtotal ?? 0),
      maxUses: cp.maxUses != null ? String(cp.maxUses) : '',
      validFrom: cp.validFrom || '',
      validUntil: cp.validUntil || '',
      isActive: cp.isActive,
    });
    setFormOpen(true);
  };

  const applyPreset = (preset: 'TEATER' | 'FLAT' | 'KAMPUS') => {
    if (preset === 'TEATER') {
      setForm((prev) => ({
        ...prev,
        code: editingCode ? prev.code : 'TEATERSAHABAT25',
        title: 'Tarif Persahabatan Sesama Teater (25%)',
        audienceNote: 'Khusus sesama sanggar & komunitas teater',
        description:
          'Harga khusus sesama kelompok teater mitra untuk kebutuhan pementasan maupun latihan panggung.',
        discountType: 'PERCENT',
        discountValue: '25',
        maxDiscountAmount: '',
        minSubtotal: '100000',
      }));
    } else if (preset === 'FLAT') {
      setForm((prev) => ({
        ...prev,
        code: editingCode ? prev.code : 'POTONGAN50RB',
        title: 'Potongan Langsung Rp 50.000',
        audienceNote: 'Komunitas seni & produksi indie',
        description: 'Potongan nominal langsung untuk total sewa minimal Rp 250.000.',
        discountType: 'FIXED',
        discountValue: '50000',
        maxDiscountAmount: '',
        minSubtotal: '250000',
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        code: editingCode ? prev.code : 'FESTIVAL15',
        title: 'Dukungan Festival & Pentas Pelajar (15%)',
        audienceNote: 'UKM Teater, OSIS, & sekolah',
        description: 'Diskon 15% hingga Rp 200.000 untuk produksi festival atau pentas seni.',
        discountType: 'PERCENT',
        discountValue: '15',
        maxDiscountAmount: '200000',
        minSubtotal: '150000',
      }));
    }
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        title: form.title.trim(),
        description: form.description.trim() || null,
        audienceNote: form.audienceNote.trim() || null,
        discountType: form.discountType,
        discountValue: Number(form.discountValue || 0),
        maxDiscountAmount:
          form.discountType === 'PERCENT' && form.maxDiscountAmount.trim() !== ''
            ? Number(form.maxDiscountAmount)
            : null,
        minSubtotal: Number(form.minSubtotal || 0),
        maxUses: form.maxUses.trim() !== '' ? Number(form.maxUses) : null,
        validFrom: form.validFrom.trim() || null,
        validUntil: form.validUntil.trim() || null,
        isActive: form.isActive,
      };

      if (editingCode) {
        await apiFetch(`/api/admin/coupons/${encodeURIComponent(editingCode)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/coupons', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setFormOpen(false);
      await loadCoupons();
      onFeedback({
        open: true,
        kicker: 'KUPON / TERSIMPAN',
        title: editingCode
          ? `Kupon ${editingCode} diperbarui`
          : `Kupon ${payload.code} dibuat`,
        description:
          'Kode kupon siap dibagikan ke sesama teater atau penyewa dan langsung dapat dipakai saat pengajuan sewa.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KUPON / GAGAL',
        title: 'Gagal menyimpan kode kupon',
        description: err?.message || 'Periksa kembali kolom kode dan nilai diskon.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cp: DiscountCoupon) => {
    try {
      await apiFetch(`/api/admin/coupons/${encodeURIComponent(cp.code)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !cp.isActive }),
      });
      await loadCoupons();
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KUPON / GAGAL',
        title: 'Gagal mengubah status kupon',
        description: err?.message,
        tone: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/coupons/${encodeURIComponent(deleteTarget.code)}`, {
        method: 'DELETE',
      });
      const removedCode = deleteTarget.code;
      setDeleteTarget(null);
      await loadCoupons();
      onFeedback({
        open: true,
        kicker: 'KUPON / DIHAPUS',
        title: `Kupon ${removedCode} dihapus`,
        description: 'Kode kupon sudah tidak dapat digunakan pada pengajuan baru.',
        tone: 'info',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KUPON / GAGAL',
        title: 'Gagal menghapus kupon',
        description: err?.message,
        tone: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const filteredCoupons = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((cp) => {
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && cp.isActive) ||
        (statusFilter === 'INACTIVE' && !cp.isActive);
      const matchQ =
        !q ||
        cp.code.toLowerCase().includes(q) ||
        cp.title.toLowerCase().includes(q) ||
        (cp.audienceNote || '').toLowerCase().includes(q) ||
        (cp.description || '').toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [coupons, search, statusFilter]);

  const activeCount = coupons.filter((c) => c.isActive).length;
  const totalUses = coupons.reduce((sum, c) => sum + Number(c.usedCount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            FINANCE / KUPON &amp; TARIF KOMUNITAS
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">
            Kode Kupon &amp; Diskon
          </h1>
          <p className="mt-1 text-xs text-[#6C6B84] dark:text-[#9190AB]">
            Kelola kode potongan harga untuk sesama komunitas teater, grup pementasan,
            atau program promo musiman.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Buat kupon baru
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Kupon Aktif</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#1D5C43] dark:text-[#9BE0C2]">
            {activeCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Total Pemakaian Kupon</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#4A497A] dark:text-[#B9B4F4]">
            {totalUses}×
          </p>
        </div>
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Total Kode Terdaftar</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {coupons.length}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-[#E5DFF2] bg-white/90 p-1 w-fit dark:border-[#2D3049] dark:bg-[#181A2A]">
          {[
            { key: 'ALL', label: 'Semua' },
            { key: 'ACTIVE', label: 'Aktif' },
            { key: 'INACTIVE', label: 'Nonaktif' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatusFilter(t.key as any)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === t.key
                  ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                  : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C6B84]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode, nama promo, atau komunitas..."
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {/* Coupons List */}
      {loading ? (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-8 text-center text-xs text-[#6C6B84] dark:border-[#2D3049] dark:bg-[#181A2A]">
          Memuat daftar kupon...
        </div>
      ) : filteredCoupons.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DCD6EC] bg-white/90 p-10 text-center space-y-3 dark:border-[#323654] dark:bg-[#181A2A]">
          <TicketPercent className="mx-auto h-7 w-7 text-[#7A639B] dark:text-[#B9B4F4]" />
          <p className="text-sm font-semibold">Belum ada kupon yang cocok</p>
          <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
            Buat kode kupon baru untuk memberikan tarif khusus bagi sesama grup teater.
          </p>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            Buat Kupon Pertama
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCoupons.map((cp) => {
            const discountSummary =
              cp.discountType === 'PERCENT'
                ? `${cp.discountValue}%${
                    cp.maxDiscountAmount
                      ? ` (maks. ${formatIDR(cp.maxDiscountAmount)})`
                      : ''
                  }`
                : formatIDR(cp.discountValue);

            return (
              <div
                key={cp.code}
                className={`rounded-xl border bg-white/95 p-5 flex flex-col justify-between gap-4 transition-colors dark:bg-[#181A2A] ${
                  cp.isActive
                    ? 'border-[#E5DFF2] dark:border-[#2D3049]'
                    : 'border-[#E5DFF2]/70 opacity-75 dark:border-[#2D3049]/70'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular rounded-md border border-[#D5CCF0] bg-[#EFE8FB]/80 px-2.5 py-1 text-sm font-bold tracking-wider text-[#4A497A] dark:border-[#3C4063] dark:bg-[#1F213B] dark:text-[#B9B4F4]">
                          {cp.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(cp.code)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DCD6EC] bg-white px-2 py-1 text-[11px] font-medium text-[#4D4C66] hover:bg-[#F8F5FC] cursor-pointer dark:border-[#323654] dark:bg-[#212438] dark:text-[#C2C0D6]"
                          title="Salin kode kupon"
                        >
                          {copiedCode === cp.code ? (
                            <>
                              <Check className="h-3 w-3 text-[#1D5C43] dark:text-[#9BE0C2]" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Salin
                            </>
                          )}
                        </button>
                      </div>
                      <h3 className="text-base font-semibold text-[#1D1F30] dark:text-[#F4F2FA] pt-0.5">
                        {cp.title}
                      </h3>
                    </div>

                    <span
                      className={`inline-flex rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                        cp.isActive
                          ? 'border-[#BBE2CE] bg-[#E6F6EE] text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]'
                          : 'border-[#DCD6EC] bg-[#F5F2FA] text-[#6C6B84] dark:border-[#323654] dark:bg-[#212438] dark:text-[#9190AB]'
                      }`}
                    >
                      {cp.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>

                  {cp.description ? (
                    <p className="text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                      {cp.description}
                    </p>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/70 p-3 text-xs dark:border-[#2D3049] dark:bg-[#212438]">
                    <div>
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Potongan Harga
                      </p>
                      <p className="font-mono-tabular font-bold text-[#1D5C43] dark:text-[#9BE0C2]">
                        {discountSummary}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Minimal Sewa
                      </p>
                      <p className="font-mono-tabular font-semibold">
                        {cp.minSubtotal > 0 ? formatIDR(cp.minSubtotal) : 'Tanpa minimal'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Pemakaian
                      </p>
                      <p className="font-mono-tabular font-semibold">
                        {cp.usedCount}
                        {cp.maxUses ? ` / ${cp.maxUses} kuota` : '× (tak terbatas)'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Masa Berlaku
                      </p>
                      <p className="tabular-nums font-medium">
                        {cp.validFrom || cp.validUntil
                          ? `${cp.validFrom ? formatDateID(cp.validFrom) : 'Sekarang'} – ${
                              cp.validUntil ? formatDateID(cp.validUntil) : 'Seterusnya'
                            }`
                          : 'Selalu berlaku'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
                  <span className="text-[11px] font-medium text-[#7A639B] dark:text-[#DFBCEF]">
                    {cp.audienceNote || 'Berlaku umum'}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleToggleActive(cp)}
                    >
                      {cp.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openEditModal(cp)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Ubah
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(cp)}
                      aria-label={`Hapus kupon ${cp.code}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#8B2B2B] dark:text-[#F0AAAA]" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Coupon Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              {editingCode ? 'UBAH KODE KUPON' : 'KUPON DISKON BARU'}
            </p>
            <DialogTitle>
              {editingCode ? `Edit Kupon ${editingCode}` : 'Buat Kode Kupon / Diskon'}
            </DialogTitle>
          </DialogHeader>

          {!editingCode ? (
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#6C6B84] dark:text-[#9190AB]">
                Template Cepat:
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset('TEATER')}
                  className="rounded-md border border-[#DCD6EC] bg-[#F8F5FC] px-2.5 py-1 text-[11px] font-semibold text-[#4A497A] hover:bg-[#EFE8FB] cursor-pointer dark:border-[#323654] dark:bg-[#212438] dark:text-[#B9B4F4]"
                >
                  Sesama Teater 25%
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('KAMPUS')}
                  className="rounded-md border border-[#DCD6EC] bg-[#F8F5FC] px-2.5 py-1 text-[11px] font-semibold text-[#4A497A] hover:bg-[#EFE8FB] cursor-pointer dark:border-[#323654] dark:bg-[#212438] dark:text-[#B9B4F4]"
                >
                  Teater Kampus 15%
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('FLAT')}
                  className="rounded-md border border-[#DCD6EC] bg-[#F8F5FC] px-2.5 py-1 text-[11px] font-semibold text-[#4A497A] hover:bg-[#EFE8FB] cursor-pointer dark:border-[#323654] dark:bg-[#212438] dark:text-[#B9B4F4]"
                >
                  Potongan Rp 50.000
                </button>
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSaveCoupon} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Kode Kupon *</label>
                <Input
                  required
                  disabled={Boolean(editingCode)}
                  value={form.code}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                    })
                  }
                  placeholder="cth: TEATERKAWAN"
                  className="font-mono-tabular uppercase"
                />
                <p className="mt-1 text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                  Huruf kapital, angka, tanda hubung (-/_).
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Peruntukan</label>
                <Input
                  value={form.audienceNote}
                  onChange={(e) => setForm({ ...form, audienceNote: e.target.value })}
                  placeholder="cth: Khusus sesama komunitas teater"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Judul Promo / Kupon *</label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="cth: Diskon Persahabatan Komunitas Teater"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Jenis Potongan *</label>
                <select
                  value={form.discountType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      discountType: e.target.value as CouponDiscountType,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  <option value="PERCENT">Persentase (%)</option>
                  <option value="FIXED">Nominal Tetap (Rp)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {form.discountType === 'PERCENT'
                    ? 'Persentase Diskon (%) *'
                    : 'Nominal Potongan (Rp) *'}
                </label>
                <Input
                  required
                  type="number"
                  min={1}
                  max={form.discountType === 'PERCENT' ? 100 : undefined}
                  value={form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                  className="font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Minimal Subtotal (Rp)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={form.minSubtotal}
                  onChange={(e) => setForm({ ...form, minSubtotal: e.target.value })}
                  className="font-mono-tabular"
                />
              </div>

              {form.discountType === 'PERCENT' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Maks. Diskon (Rp)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="Opsional"
                    value={form.maxDiscountAmount}
                    onChange={(e) =>
                      setForm({ ...form, maxDiscountAmount: e.target.value })
                    }
                    className="font-mono-tabular"
                  />
                </div>
              ) : (
                <div className="hidden sm:block" />
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold">Kuota Pemakaian</label>
                <Input
                  type="number"
                  min={1}
                  placeholder="Tak terbatas"
                  value={form.maxUses}
                  onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
                  className="font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Berlaku Mulai</label>
                <Input
                  type="date"
                  value={form.validFrom}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Berlaku Sampai</label>
                <Input
                  type="date"
                  min={form.validFrom || undefined}
                  value={form.validUntil}
                  onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Keterangan</label>
              <Textarea
                rows={2}
                placeholder="Catatan syarat atau nama komunitas teater..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="h-4 w-4 accent-[#4A497A] dark:accent-[#8E89E6]"
              />
              <span>Aktifkan kode kupon ini sekarang</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? 'Menyimpan...'
                  : editingCode
                  ? 'Simpan perubahan'
                  : 'Simpan kupon'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-sm p-6">
          <DialogHeader>
            <DialogTitle>Hapus kupon {deleteTarget?.code}?</DialogTitle>
          </DialogHeader>
          <p className="mt-2 text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
            Kupon yang sudah dihapus tidak dapat digunakan lagi oleh penyewa baru. Transaksi
            yang sebelumnya menggunakan kupon ini tetap tercatat aman.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting ? 'Menghapus...' : 'Hapus kupon'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
