import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PackagePlus,
  Plus,
  Truck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { formatDateID, formatIDR } from '../../lib/utils.ts';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

interface AdminScmViewProps {
  defaultTab?: 'procurement' | 'suppliers' | 'maintenance';
  onFeedback: (fb: FeedbackModalState) => void;
}

export function AdminScmView({
  defaultTab = 'procurement',
  onFeedback,
}: AdminScmViewProps) {
  const { appUser } = useAuth();
  const isAdmin = appUser?.role === 'ADMIN';

  const [tab, setTab] = React.useState<'procurement' | 'suppliers' | 'maintenance'>(
    defaultTab
  );
  React.useEffect(() => setTab(defaultTab), [defaultTab]);

  const [procData, setProcData] = React.useState<any>(null);
  const [suppliers, setSuppliers] = React.useState<any[]>([]);
  const [maintenance, setMaintenance] = React.useState<any[]>([]);
  const [products, setProducts] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Procurement form (Figma Page 11)
  const [poForm, setPoForm] = React.useState({
    requestType: 'PURCHASE',
    supplierId: '',
    productId: '',
    itemName: '',
    quantity: 1,
    unitCost: 0,
    title: '',
    reason: '',
    expectedDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  // Supplier modal
  const [supOpen, setSupOpen] = React.useState(false);
  const [supForm, setSupForm] = React.useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    suppliedCategories: '',
  });

  // Maintenance form (Figma Page 11)
  const [mntForm, setMntForm] = React.useState({
    productId: '',
    issueDescription: '',
    actionTaken: '',
    cost: 0,
    performedBy: 'Tim BUMB RENTAL',
  });

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, supRes, mntRes, prodRes] = await Promise.all([
        apiFetch('/api/admin/procurement'),
        apiFetch<{ suppliers: any[] }>('/api/admin/suppliers'),
        apiFetch<{ records: any[] }>('/api/admin/maintenance'),
        apiFetch<{ products: any[] }>('/api/admin/products'),
      ]);
      setProcData(poRes);
      setSuppliers(supRes.suppliers);
      setMaintenance(mntRes.records);
      setProducts(prodRes.products);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  const submitProcurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenProd = products.find((p) => String(p.id) === poForm.productId);
    const resolvedItemName = poForm.itemName.trim() || chosenProd?.name || poForm.title;
    try {
      await apiFetch('/api/admin/procurement', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: poForm.supplierId ? Number(poForm.supplierId) : null,
          requestType: poForm.requestType,
          title: poForm.title.trim() || `Pengadaan ${resolvedItemName}`,
          reason: poForm.reason,
          expectedDate: poForm.expectedDate,
          items: [
            {
              productId: poForm.productId ? Number(poForm.productId) : null,
              itemName: resolvedItemName,
              quantity: poForm.quantity,
              unitCost: poForm.unitCost,
            },
          ],
        }),
      });
      setPoForm({
        requestType: 'PURCHASE',
        supplierId: '',
        productId: '',
        itemName: '',
        quantity: 1,
        unitCost: 0,
        title: '',
        reason: '',
        expectedDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'SCM / TERSIMPAN',
        title: 'Permintaan pengadaan diajukan',
        description:
          'Permintaan telah dicatat ke dalam daftar pengadaan dan siap diproses hingga penerimaan barang.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'SCM / GAGAL',
        title: 'Gagal mengajukan pengadaan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const updatePoStatus = async (poId: number, status: string) => {
    try {
      await apiFetch(`/api/admin/procurement/${poId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'SCM / DIPERBARUI',
        title: `Status pengadaan diperbarui menjadi ${status}`,
        description: 'Riwayat pengadaan diperbarui.',
        tone: 'info',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'SCM / GAGAL',
        title: 'Gagal memperbarui status',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const receiveGoods = async (po: any) => {
    try {
      await apiFetch(`/api/admin/procurement/${po.id}/receive`, {
        method: 'POST',
        body: JSON.stringify({
          conditionSummary: 'BAIK',
          notes: `Penerimaan penuh untuk ${po.poCode}.`,
        }),
      });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'SCM / PENERIMAAN BARANG',
        title: `Barang ${po.poCode} diterima`,
        description:
          'Stok inventaris otomatis bertambah dan riwayat pergerakan stok telah dicatat.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'SCM / GAGAL',
        title: 'Gagal mencatat penerimaan barang',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const submitSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/suppliers', {
        method: 'POST',
        body: JSON.stringify(supForm),
      });
      setSupOpen(false);
      setSupForm({
        name: '',
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        suppliedCategories: '',
      });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'SCM / TERSIMPAN',
        title: 'Pemasok baru ditambahkan',
        description: 'Data pemasok siap dipilih pada pengadaan berikutnya.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'SCM / GAGAL',
        title: 'Gagal menambah pemasok',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const submitMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mntForm.productId || !mntForm.issueDescription.trim()) return;
    try {
      await apiFetch('/api/admin/maintenance', {
        method: 'POST',
        body: JSON.stringify(mntForm),
      });
      setMntForm({
        productId: '',
        issueDescription: '',
        actionTaken: '',
        cost: 0,
        performedBy: 'Tim BUMB RENTAL',
      });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'SCM / PERAWATAN',
        title: 'Jadwal perawatan dicatat',
        description:
          '1 unit dialihkan ke status perawatan agar tidak terpesan ganda selama perbaikan.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'SCM / GAGAL',
        title: 'Gagal mencatat perawatan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const completeMaintenance = async (rec: any) => {
    try {
      await apiFetch(`/api/admin/maintenance/${rec.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'COMPLETED',
          actionTaken: rec.actionTaken || 'Perawatan selesai & lolos uji kelayakan.',
        }),
      });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'SCM / TERSIMPAN',
        title: `${rec.maintenanceCode} selesai dirawat`,
        description: 'Aset dikembalikan ke stok Tersedia dengan kondisi Baik.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'SCM / GAGAL',
        title: 'Gagal menyelesaikan perawatan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            SCM / Rantai Pasok &amp; Pemeliharaan Aset
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">
            {tab === 'suppliers'
              ? 'Pemasok'
              : tab === 'maintenance'
              ? 'Perawatan aset'
              : 'Pengadaan & Penerimaan'}
          </h1>
        </div>
        {tab === 'suppliers' && isAdmin ? (
          <Button onClick={() => setSupOpen(true)}>
            <Plus className="h-4 w-4" />
            Tambah Pemasok
          </Button>
        ) : null}
      </div>

      <div className="flex items-center gap-1 w-fit rounded-lg border border-[#E5DFF2] bg-white/95 p-1 backdrop-blur-sm dark:border-[#2D3049] dark:bg-[#181A2A]">
        {[
          { key: 'procurement', label: 'Permintaan pengadaan & terima barang' },
          { key: 'suppliers', label: 'Pemasok' },
          { key: 'maintenance', label: 'Perawatan aset' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as any)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.key
                ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'procurement' && (
        <div className="space-y-6">
          {/* Low stock alerts linked directly to Procurement */}
          {procData?.lowStockProducts?.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFBCEF] bg-[#FAF0F6]/90 px-5 py-3.5 text-xs text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B]/80 dark:text-[#DFBCEF]">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  <span className="font-semibold">Rekomendasi restok otomatis:</span>{' '}
                  {procData.lowStockProducts
                    .map((p: any) => `${p.productName} (sisa ${p.availableQuantity})`)
                    .join(', ')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const first = procData.lowStockProducts[0];
                  setPoForm((prev) => ({
                    ...prev,
                    productId: String(first.productId),
                    itemName: first.productName,
                    title: `Restok ${first.productName}`,
                    reason: `Stok tersedia (${first.availableQuantity}) mencapai batas minimum.`,
                    quantity: 2,
                  }));
                }}
                className="font-semibold underline cursor-pointer"
              >
                Isi form restok →
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Form Permintaan Pengadaan */}
            <form
              onSubmit={submitProcurement}
              className="lg:col-span-5 rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]"
            >
              <div className="flex items-center gap-2">
                <PackagePlus className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
                <h2 className="text-base font-semibold">Permintaan pengadaan baru</h2>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Jenis</label>
                  <select
                    value={poForm.requestType}
                    onChange={(e) =>
                      setPoForm({ ...poForm, requestType: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                  >
                    <option value="PURCHASE">Pembelian (PO)</option>
                    <option value="DONATION">Hibah / Donasi</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Pemasok</label>
                  <select
                    value={poForm.supplierId}
                    onChange={(e) =>
                      setPoForm({ ...poForm, supplierId: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                  >
                    <option value="">Internal / Hibah</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Tautkan ke produk katalog (opsional, untuk tambah stok otomatis saat diterima)
                </label>
                <select
                  value={poForm.productId}
                  onChange={(e) => {
                    const p = products.find((x) => String(x.id) === e.target.value);
                    setPoForm({
                      ...poForm,
                      productId: e.target.value,
                      itemName: p ? p.name : poForm.itemName,
                    });
                  }}
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  <option value="">-- Item baru / non-katalog --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                required
                placeholder="Judul permintaan (mis. Pengadaan 2 Lampu PAR LED)"
                value={poForm.title}
                onChange={(e) => setPoForm({ ...poForm, title: e.target.value })}
              />

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Qty</label>
                  <Input
                    type="number"
                    min={1}
                    value={poForm.quantity}
                    onChange={(e) =>
                      setPoForm({
                        ...poForm,
                        quantity: Math.max(1, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold">
                    Estimasi biaya / unit (Rp)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    disabled={poForm.requestType === 'DONATION'}
                    value={poForm.unitCost}
                    onChange={(e) =>
                      setPoForm({ ...poForm, unitCost: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              <Textarea
                placeholder="Alasan / kebutuhan produksi..."
                value={poForm.reason}
                onChange={(e) => setPoForm({ ...poForm, reason: e.target.value })}
              />

              <Button type="submit" className="w-full">
                Ajukan pengadaan
              </Button>
            </form>

            {/* Right: Daftar Pengadaan & Penerimaan Barang */}
            <div className="lg:col-span-7 rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
              <div className="border-b border-[#E5DFF2] px-5 py-4 dark:border-[#2D3049]">
                <h2 className="text-base font-semibold">
                  Daftar pengadaan &amp; penerimaan barang
                </h2>
              </div>
              <div className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {loading ? (
                  <p className="p-6 text-xs text-[#6C6B84] dark:text-[#9190AB]">Memuat pengadaan...</p>
                ) : (
                  (procData?.orders || []).map((po: any) => (
                    <div key={po.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-sm font-bold">
                              {po.poCode}
                            </span>
                            <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                              · {po.requestType} · {po.supplierName}
                            </span>
                          </div>
                          <p className="mt-0.5 font-semibold">{po.title}</p>
                        </div>
                        <span className="rounded-md border border-[#DCD6EC] bg-[#F8F5FC] px-2.5 py-0.5 text-xs font-semibold dark:border-[#323654] dark:bg-[#212438]">
                          {po.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                        <span>
                          Item: {po.items?.map((i: any) => `${i.itemName} (×${i.quantity})`).join(', ')}
                        </span>
                        <span className="font-mono-tabular font-semibold">
                          Total: {formatIDR(po.totalCost)}
                        </span>
                      </div>

                      {po.status !== 'RECEIVED' && po.status !== 'CANCELLED' ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {isAdmin && po.status === 'REQUESTED' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => updatePoStatus(po.id, 'APPROVED')}
                            >
                              Setujui PO
                            </Button>
                          ) : null}
                          {isAdmin && po.status === 'APPROVED' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => updatePoStatus(po.id, 'ORDERED')}
                            >
                              Tandai Dipesan
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => receiveGoods(po)}
                          >
                            <Truck className="h-3.5 w-3.5" />
                            Terima Barang &amp; Tambah Stok
                          </Button>
                        </div>
                      ) : po.receipts?.length > 0 ? (
                        <p className="text-xs text-[#1D5C43] dark:text-[#9BE0C2]">
                          Diterima: {po.receipts[0].receiptCode} pada{' '}
                          {formatDateID(po.receipts[0].receivedDate)}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                <tr>
                  <th className="px-5 py-3">Pemasok</th>
                  <th className="px-5 py-3">Kontak</th>
                  <th className="px-5 py-3">Kategori Pasokan</th>
                  <th className="px-5 py-3 text-right">Order</th>
                  <th className="px-5 py-3 text-right">Total Nilai Pengadaan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#212438]/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold">{s.name}</p>
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        {s.address}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-medium">{s.contactPerson || '-'}</p>
                      <p className="font-mono-tabular text-[#6C6B84] dark:text-[#9190AB]">{s.phone}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">{s.suppliedCategories || '-'}</td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular">
                      {s.orderCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                      {formatIDR(s.totalSpend)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'maintenance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={submitMaintenance}
            className="lg:col-span-5 rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]"
          >
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-[#7A639B] dark:text-[#DFBCEF]" />
              <h2 className="text-base font-semibold">Catat perawatan aset</h2>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Pilih produk *</label>
              <select
                required
                value={mntForm.productId}
                onChange={(e) =>
                  setMntForm({ ...mntForm, productId: e.target.value })
                }
                className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
              >
                <option value="">-- Pilih aset --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <Textarea
              required
              placeholder="Deskripsi kendala atau kerusakan..."
              value={mntForm.issueDescription}
              onChange={(e) =>
                setMntForm({ ...mntForm, issueDescription: e.target.value })
              }
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Estimasi biaya (Rp)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={mntForm.cost}
                  onChange={(e) =>
                    setMntForm({ ...mntForm, cost: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Pelaksana</label>
                <Input
                  value={mntForm.performedBy}
                  onChange={(e) =>
                    setMntForm({ ...mntForm, performedBy: e.target.value })
                  }
                />
              </div>
            </div>
            <Button type="submit" className="w-full">
              Simpan catatan perawatan
            </Button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="border-b border-[#E5DFF2] px-5 py-4 dark:border-[#2D3049]">
              <h2 className="text-base font-semibold">Riwayat &amp; antrean perawatan</h2>
            </div>
            <div className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
              {maintenance.map((m) => (
                <div key={m.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold">
                        {m.maintenanceCode}
                      </span>
                      <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        · {m.assetCode} · {formatDateID(m.reportedDate)}
                      </span>
                    </div>
                    <p className="font-semibold text-sm">{m.productName}</p>
                    <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                      {m.issueDescription}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tabular text-xs font-semibold">
                      {formatIDR(m.cost)}
                    </span>
                    {m.status !== 'COMPLETED' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => completeMaintenance(m)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Selesai
                      </Button>
                    ) : (
                      <span className="text-xs font-semibold text-[#1D5C43] dark:text-[#9BE0C2]">
                        Selesai
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Supplier Dialog */}
      <Dialog open={supOpen} onOpenChange={setSupOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              SCM / PEMASOK BARU
            </p>
            <DialogTitle>Tambah Pemasok</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitSupplier} className="mt-4 space-y-3.5">
            <Input
              required
              placeholder="Nama usaha / konveksi *"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                placeholder="Nama narahubung"
                value={supForm.contactPerson}
                onChange={(e) =>
                  setSupForm({ ...supForm, contactPerson: e.target.value })
                }
              />
              <Input
                required
                placeholder="Telepon / WA *"
                value={supForm.phone}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
              />
            </div>
            <Input
              type="email"
              placeholder="Email"
              value={supForm.email}
              onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
            />
            <Input
              placeholder="Kategori pasokan (mis. Kostum, Lighting)"
              value={supForm.suppliedCategories}
              onChange={(e) =>
                setSupForm({ ...supForm, suppliedCategories: e.target.value })
              }
            />
            <Textarea
              placeholder="Alamat pemasok..."
              value={supForm.address}
              onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setSupOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan pemasok</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
