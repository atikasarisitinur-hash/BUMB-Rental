import * as React from 'react';
import {
  AlertTriangle,
  Archive,
  Edit3,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { readAndCompressImageFile } from '../../lib/imageUpload.ts';
import {
  formatIDR,
  getAvailabilityLabel,
  getConditionLabel,
} from '../../lib/utils.ts';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

const IMAGE_PRESETS = [
  {
    label: 'Kostum Bangsawan',
    url: '/src/assets/images/kostum_bangsawan_studio_1797492041184.jpg',
  },
  {
    label: 'Beskap Demang & Batik',
    url: '/src/assets/images/beskap_demang_studio_1797491489039.jpg',
  },
  {
    label: 'Setelan Formal & Kasual',
    url: '/src/assets/images/busana_blazer_studio_1797492042053.jpg',
  },
  {
    label: 'Mantel Panjang & Syal',
    url: '/src/assets/images/mantel_detektif_studio_1797491490469.jpg',
  },
  {
    label: 'Geber Panggung Hitam',
    url: '/src/assets/images/geber_hitam_studio_1797491489785.jpg',
  },
  {
    label: 'Lampu Panggung PAR LED',
    url: '/src/assets/images/lampu_par_studio_1797492044701.jpg',
  },
  {
    label: 'Properti Lentera & Koper',
    url: '/src/assets/images/properti_lentera_studio_1797491491390.jpg',
  },
  {
    label: 'Meja Tulis & Kursi Lipat',
    url: '/src/assets/images/meja_kursi_studio_1797491489170.jpg',
  },
];

export function AdminInventoryProductsView({
  externalSearch,
  onFeedback,
}: {
  externalSearch?: string;
  onFeedback: (fb: FeedbackModalState) => void;
}) {
  const { appUser } = useAuth();
  const isAdmin = appUser?.role === 'ADMIN';

  const [tab, setTab] = React.useState<'inventory' | 'products' | 'movements' | 'categories'>('inventory');
  const [invData, setInvData] = React.useState<any>(null);
  const [prodData, setProdData] = React.useState<any>(null);
  const [catData, setCatData] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [search, setSearch] = React.useState(externalSearch || '');

  React.useEffect(() => {
    if (externalSearch !== undefined) {
      setSearch(externalSearch);
    }
  }, [externalSearch]);
  const [catFilter, setCatFilter] = React.useState('ALL');
  const [condFilter, setCondFilter] = React.useState('ALL');
  const [availFilter, setAvailFilter] = React.useState('ALL');

  // Category CRUD modal state
  const [catModalOpen, setCatModalOpen] = React.useState(false);
  const [editingCat, setEditingCat] = React.useState<any | null>(null);
  const [catForm, setCatForm] = React.useState({
    name: '',
    description: '',
    sortOrder: 10,
  });

  // Adjust modal
  const [adjustAsset, setAdjustAsset] = React.useState<any | null>(null);
  const [adjustForm, setAdjustForm] = React.useState({
    availableDelta: 0,
    damagedDelta: 0,
    physicalCondition: 'BAIK',
    availabilityStatus: 'TERSEDIA',
    location: '',
    notes: '',
  });

  // Create / Edit Product modal
  const [prodModalOpen, setProdModalOpen] = React.useState(false);
  const [editingProd, setEditingProd] = React.useState<any | null>(null);
  const [prodForm, setProdForm] = React.useState({
    name: '',
    sku: '',
    categoryId: '',
    description: '',
    sizeSpec: '',
    materialNote: '',
    dailyRate: 50000,
    depositAmount: 75000,
    totalQuantity: 2,
    lowStockThreshold: 2,
    location: 'Gudang Utama A-1',
    imageUrl: IMAGE_PRESETS[0].url,
  });

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [iRes, pRes, cRes] = await Promise.all([
        apiFetch('/api/admin/inventory'),
        apiFetch('/api/admin/products'),
        apiFetch<{ categories: any[] }>('/api/admin/categories'),
      ]);
      setInvData(iRes);
      setProdData(pRes);
      setCatData(cRes.categories || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openAdjust = (asset: any) => {
    setAdjustAsset(asset);
    setAdjustForm({
      availableDelta: 0,
      damagedDelta: 0,
      physicalCondition: asset.physicalCondition,
      availabilityStatus: asset.availabilityStatus,
      location: asset.location,
      notes: '',
    });
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustAsset) return;
    try {
      await apiFetch('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          inventoryId: adjustAsset.id,
          ...adjustForm,
        }),
      });
      setAdjustAsset(null);
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'INVENTARIS / TERSIMPAN',
        title: 'Status & stok aset diperbarui',
        description: 'Perubahan tercatat dalam riwayat pergerakan stok.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'INVENTARIS / GAGAL',
        title: 'Gagal memperbarui aset',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const openNewProduct = () => {
    setEditingProd(null);
    setProdForm({
      name: '',
      sku: '',
      categoryId: String(prodData?.categories?.[0]?.id || ''),
      description: '',
      sizeSpec: '',
      materialNote: '',
      dailyRate: 50000,
      depositAmount: 75000,
      totalQuantity: 2,
      lowStockThreshold: 2,
      location: 'Gudang Utama A-1',
      imageUrl: IMAGE_PRESETS[0].url,
    });
    setProdModalOpen(true);
  };

  const [uploadingImage, setUploadingImage] = React.useState(false);

  const handleProductPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const dataUrl = await readAndCompressImageFile(file, 1200);
      setProdForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KATALOG / FOTO GAGAL',
        title: 'Gambar produk tidak dapat diproses',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const openEditProduct = (p: any) => {
    setEditingProd(p);
    setProdForm({
      name: p.name,
      sku: p.sku,
      categoryId: String(p.categoryId),
      description: p.description,
      sizeSpec: p.sizeSpec || '',
      materialNote: p.materialNote || '',
      dailyRate: p.dailyRate,
      depositAmount: p.depositAmount,
      totalQuantity: p.inventory?.totalQuantity ?? 1,
      lowStockThreshold: p.inventory?.lowStockThreshold ?? 2,
      location: p.inventory?.location ?? 'Gudang Utama A-1',
      imageUrl: p.imageUrl || IMAGE_PRESETS[0].url,
    });
    setProdModalOpen(true);
  };

  const submitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProd) {
        await apiFetch(`/api/admin/products/${editingProd.id}`, {
          method: 'PATCH',
          body: JSON.stringify(prodForm),
        });
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(prodForm),
        });
      }
      setProdModalOpen(false);
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'KATALOG / TERSIMPAN',
        title: editingProd ? 'Produk diperbarui' : 'Produk baru ditambahkan',
        description: 'Katalog dan data inventaris sudah disinkronkan.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KATALOG / GAGAL',
        title: 'Gagal menyimpan produk',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const openNewCategory = () => {
    setEditingCat(null);
    setCatForm({
      name: '',
      description: '',
      sortOrder: (catData.length + 1) * 10,
    });
    setCatModalOpen(true);
  };

  const openEditCategory = (c: any) => {
    setEditingCat(c);
    setCatForm({
      name: c.name,
      description: c.description || '',
      sortOrder: c.sortOrder ?? 10,
    });
    setCatModalOpen(true);
  };

  const submitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCat) {
        await apiFetch(`/api/admin/categories/${editingCat.id}`, {
          method: 'PATCH',
          body: JSON.stringify(catForm),
        });
      } else {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(catForm),
        });
      }
      setCatModalOpen(false);
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'KATEGORI / TERSIMPAN',
        title: editingCat ? 'Kategori diperbarui' : 'Kategori baru ditambahkan',
        description: 'Perubahan kategori langsung diterapkan ke katalog publik & form produk.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KATEGORI / GAGAL',
        title: 'Gagal menyimpan kategori',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const handleDeleteCategory = async (c: any) => {
    try {
      await apiFetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'KATEGORI / DIHAPUS',
        title: `Kategori "${c.name}" dihapus`,
        description: 'Daftar kategori katalog telah diperbarui.',
        tone: 'info',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KATEGORI / DITOLAK',
        title: 'Tidak dapat menghapus kategori',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const handleArchiveProduct = async (p: any) => {
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
      await loadAll();
      onFeedback({
        open: true,
        kicker: 'KATALOG / DIARSIPKAN',
        title: 'Produk dinonaktifkan dari katalog publik',
        description: `${p.name} tidak lagi tampil untuk penyewaan baru.`,
        tone: 'info',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KATALOG / GAGAL',
        title: 'Gagal mengarsipkan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const assets = (invData?.assets || []).filter((a: any) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      a.assetCode.toLowerCase().includes(q) ||
      a.productName.toLowerCase().includes(q) ||
      a.sku.toLowerCase().includes(q) ||
      a.location.toLowerCase().includes(q);
    const matchCat = catFilter === 'ALL' || a.categorySlug === catFilter;
    const matchCond = condFilter === 'ALL' || a.physicalCondition === condFilter;
    const matchAvail = availFilter === 'ALL' || a.availabilityStatus === availFilter;
    return matchQ && matchCat && matchCond && matchAvail;
  });

  const summary = invData?.summary || {
    totalUnits: 0,
    availableUnits: 0,
    rentedUnits: 0,
    maintenanceOrDamagedUnits: 0,
    lowStockCount: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            ERP / Manajemen Aset &amp; Produk
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Inventaris</h1>
        </div>
        {isAdmin ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={openNewCategory}>
              <Tag className="h-4 w-4" />
              Tambah Kategori
            </Button>
            <Button onClick={openNewProduct}>
              <Plus className="h-4 w-4" />
              Tambah Produk
            </Button>
          </div>
        ) : null}
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total item', value: summary.totalUnits },
          { label: 'Tersedia', value: summary.availableUnits },
          { label: 'Sedang disewa', value: summary.rentedUnits },
          {
            label: 'Perlu perbaikan',
            value: summary.maintenanceOrDamagedUnits,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]"
          >
            <p className="text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
              {kpi.label}
            </p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5DFF2] bg-white/95 p-1 dark:border-[#2D3049] dark:bg-[#181A2A]">
          {[
            { key: 'inventory', label: 'Daftar aset (Inventaris)' },
            { key: 'products', label: 'Katalog produk' },
            { key: 'categories', label: 'Kategori produk' },
            { key: 'movements', label: 'Riwayat pergerakan stok' },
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
      </div>

      {tab === 'inventory' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C6B84] dark:text-[#9190AB]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode aset, nama, atau lokasi..."
                className="pl-9"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="h-10 rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
            >
              <option value="ALL">Semua Kategori</option>
              {invData?.categories?.map((c: any) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={condFilter}
              onChange={(e) => setCondFilter(e.target.value)}
              className="h-10 rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
            >
              <option value="ALL">Semua Kondisi</option>
              <option value="BAIK">Baik</option>
              <option value="PERLU_PERBAIKAN">Perlu perbaikan</option>
              <option value="BELUM_DIPERIKSA">Belum diperiksa</option>
            </select>
            <select
              value={availFilter}
              onChange={(e) => setAvailFilter(e.target.value)}
              className="h-10 rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
            >
              <option value="ALL">Semua Ketersediaan</option>
              <option value="TERSEDIA">Tersedia</option>
              <option value="SEDANG_DISEWA">Sedang disewa</option>
              <option value="PERLU_PERAWATAN">Perlu perawatan</option>
              <option value="TIDAK_TERSEDIA">Tidak tersedia</option>
            </select>
          </div>

          <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                  <tr>
                    <th className="px-5 py-3">Aset</th>
                    <th className="px-5 py-3">Nama &amp; Kategori</th>
                    <th className="px-5 py-3">Lokasi</th>
                    <th className="px-5 py-3 text-right">Stok (Tersedia/Total)</th>
                    <th className="px-5 py-3">Kondisi Fisik</th>
                    <th className="px-5 py-3">Ketersediaan</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-xs">
                        Memuat aset...
                      </td>
                    </tr>
                  ) : (
                    assets.map((a: any) => (
                      <tr
                        key={a.id}
                        className="hover:bg-[#F6F2FC]/60 dark:hover:bg-[#212438]/60"
                      >
                        <td className="px-5 py-3.5 font-mono-tabular font-semibold whitespace-nowrap">
                          {a.assetCode}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <p className="font-medium">{a.productName}</p>
                            {a.isLowStock ? (
                              <span
                                title="Stok menipis"
                                className="inline-flex items-center gap-1 rounded border border-[#DFBCEF] bg-[#FAF0F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B] dark:text-[#DFBCEF]"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                Menipis
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                            {a.sku} · {a.categoryName}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-xs">{a.location}</td>
                        <td className="px-5 py-3.5 text-right font-mono-tabular">
                          <span className="font-bold">{a.availableQuantity}</span> /{' '}
                          {a.totalQuantity}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold">
                          {getConditionLabel(a.physicalCondition)}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold">
                          {getAvailabilityLabel(a.availabilityStatus)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openAdjust(a)}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Sesuaikan
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'products' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                <tr>
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-5 py-3">Nama Produk</th>
                  <th className="px-5 py-3">Kategori</th>
                  <th className="px-5 py-3 text-right">Tarif / Hari</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {(prodData?.products || []).map((p: any) => (
                  <tr key={p.id} className="hover:bg-[#F6F2FC]/50 dark:hover:bg-[#212438]/50">
                    <td className="px-5 py-3.5 font-mono-tabular font-semibold">
                      {p.sku}
                    </td>
                    <td className="px-5 py-3.5 font-medium">{p.name}</td>
                    <td className="px-5 py-3.5 text-xs">{p.categoryName}</td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                      {formatIDR(p.dailyRate)}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      {p.isActive ? 'Aktif di katalog' : 'Diarsipkan'}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      {isAdmin ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditProduct(p)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          {p.isActive ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleArchiveProduct(p)}
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Hanya Admin</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                <tr>
                  <th className="px-5 py-3">Urutan</th>
                  <th className="px-5 py-3">Nama Kategori</th>
                  <th className="px-5 py-3">Slug</th>
                  <th className="px-5 py-3">Deskripsi</th>
                  <th className="px-5 py-3 text-right">Jumlah Produk</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {catData.map((c: any) => (
                  <tr key={c.id} className="hover:bg-[#F6F2FC]/60 dark:hover:bg-[#212438]/60">
                    <td className="px-5 py-3.5 font-mono-tabular text-xs font-semibold">
                      #{c.sortOrder}
                    </td>
                    <td className="px-5 py-3.5 font-semibold">{c.name}</td>
                    <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#6C6B84] dark:text-[#9190AB]">
                      {c.slug}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                      {c.description || '-'}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                      {c.productCount ?? 0}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      {isAdmin ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditCategory(c)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={(c.productCount ?? 0) > 0}
                            title={
                              (c.productCount ?? 0) > 0
                                ? 'Kategori masih dipakai oleh produk'
                                : 'Hapus kategori'
                            }
                            onClick={() => handleDeleteCategory(c)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#8B2B2B]" />
                          </Button>
                        </>
                      ) : (
                        <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Hanya Admin</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                <tr>
                  <th className="px-5 py-3">Tipe</th>
                  <th className="px-5 py-3">Produk</th>
                  <th className="px-5 py-3 text-right">Perubahan</th>
                  <th className="px-5 py-3">Referensi</th>
                  <th className="px-5 py-3">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {(invData?.movements || []).map((m: any) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3 font-mono-tabular text-xs font-semibold">
                      {m.movementType}
                    </td>
                    <td className="px-5 py-3">
                      {m.productName}{' '}
                      <span className="font-mono-tabular text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        ({m.sku})
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular font-bold">
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-5 py-3 font-mono-tabular text-xs">
                      {m.referenceCode || '-'}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                      {m.notes || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Adjust Inventory Modal */}
      <Dialog open={Boolean(adjustAsset)} onOpenChange={(o) => !o && setAdjustAsset(null)}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              INVENTARIS / PENYESUAIAN
            </p>
            <DialogTitle>{adjustAsset?.productName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitAdjust} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Delta stok tersedia (+/-)
                </label>
                <Input
                  type="number"
                  value={adjustForm.availableDelta}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, availableDelta: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Delta rusak (+/-)
                </label>
                <Input
                  type="number"
                  value={adjustForm.damagedDelta}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, damagedDelta: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Kondisi fisik</label>
                <select
                  value={adjustForm.physicalCondition}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, physicalCondition: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  <option value="BAIK">Baik</option>
                  <option value="PERLU_PERBAIKAN">Perlu perbaikan</option>
                  <option value="BELUM_DIPERIKSA">Belum diperiksa</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Ketersediaan</label>
                <select
                  value={adjustForm.availabilityStatus}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, availabilityStatus: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  <option value="TERSEDIA">Tersedia</option>
                  <option value="SEDANG_DISEWA">Sedang disewa</option>
                  <option value="PERLU_PERAWATAN">Perlu perawatan</option>
                  <option value="TIDAK_TERSEDIA">Tidak tersedia</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Lokasi rak/lemari</label>
              <Input
                value={adjustForm.location}
                onChange={(e) =>
                  setAdjustForm({ ...adjustForm, location: e.target.value })
                }
              />
            </div>
            <Textarea
              placeholder="Alasan penyesuaian stok atau catatan inspeksi..."
              value={adjustForm.notes}
              onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setAdjustAsset(null)}
              >
                Batal
              </Button>
              <Button type="submit">Simpan perubahan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Product Create / Edit Modal */}
      <Dialog open={prodModalOpen} onOpenChange={setProdModalOpen}>
        <DialogContent className="max-w-lg p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              KATALOG PRODUK
            </p>
            <DialogTitle>
              {editingProd ? 'Edit Produk Katalog' : 'Tambah Produk Baru'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitProduct} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold">Nama produk *</label>
                <Input
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">SKU *</label>
                <Input
                  required
                  value={prodForm.sku}
                  onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Kategori *</label>
                <select
                  required
                  value={prodForm.categoryId}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, categoryId: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  {(prodData?.categories || []).map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Preset Foto Studio
                </label>
                <select
                  value={
                    IMAGE_PRESETS.some((img) => img.url === prodForm.imageUrl)
                      ? prodForm.imageUrl
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      setProdForm({ ...prodForm, imageUrl: e.target.value });
                    }
                  }}
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  <option value="">-- Kustom / Unggahan --</option>
                  {IMAGE_PRESETS.map((img) => (
                    <option key={img.url} value={img.url}>
                      {img.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Custom Photo Upload + Preview */}
            <div className="flex items-center gap-3 rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/80 p-3 dark:border-[#2D3049] dark:bg-[#212438]">
              <img
                src={prodForm.imageUrl || IMAGE_PRESETS[0].url}
                alt="Preview produk"
                className="h-14 w-16 shrink-0 rounded border border-[#E5DFF2] object-cover dark:border-[#2D3049]"
              />
              <div className="flex-1 space-y-1.5 min-w-0">
                <label className="inline-flex items-center gap-1.5 rounded-md border border-[#4A497A]/40 bg-white px-2.5 py-1 text-xs font-semibold text-[#4A497A] hover:bg-[#EFE8FB]/60 cursor-pointer dark:border-[#8E89E6]/40 dark:bg-[#181A2A] dark:text-[#B9B4F4]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingImage ? 'Memproses...' : 'Unggah Foto Produk'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingImage}
                    onChange={handleProductPhotoUpload}
                    className="sr-only"
                  />
                </label>
                <Input
                  value={
                    prodForm.imageUrl.startsWith('data:image/') ? '' : prodForm.imageUrl
                  }
                  onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                  placeholder={
                    prodForm.imageUrl.startsWith('data:image/')
                      ? 'Foto kustom diunggah dari perangkat'
                      : 'Atau tempel URL HTTPS / pilih preset'
                  }
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Tarif / hari (Rp)</label>
                <Input
                  type="number"
                  min={0}
                  value={prodForm.dailyRate}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, dailyRate: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Deposit (Rp)</label>
                <Input
                  type="number"
                  min={0}
                  value={prodForm.depositAmount}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, depositAmount: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {editingProd ? 'Total unit stok' : 'Stok awal'}
                </label>
                <Input
                  type="number"
                  min={0}
                  value={prodForm.totalQuantity}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, totalQuantity: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                placeholder="Ukuran / spesifikasi"
                value={prodForm.sizeSpec}
                onChange={(e) => setProdForm({ ...prodForm, sizeSpec: e.target.value })}
              />
              <Input
                placeholder="Lokasi gudang"
                value={prodForm.location}
                onChange={(e) => setProdForm({ ...prodForm, location: e.target.value })}
              />
            </div>
            <Textarea
              placeholder="Deskripsi perlengkapan..."
              value={prodForm.description}
              onChange={(e) =>
                setProdForm({ ...prodForm, description: e.target.value })
              }
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setProdModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit">Simpan produk</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Category Create / Edit Modal */}
      <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              KATEGORI KATALOG
            </p>
            <DialogTitle>
              {editingCat ? 'Edit Kategori Produk' : 'Tambah Kategori Baru'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitCategory} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Nama kategori *</label>
              <Input
                required
                placeholder="Contoh: Kostum Cosplay / Jas Formal / Dekorasi"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Urutan tampilan</label>
              <Input
                type="number"
                min={0}
                value={catForm.sortOrder}
                onChange={(e) =>
                  setCatForm({ ...catForm, sortOrder: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Deskripsi (opsional)</label>
              <Textarea
                placeholder="Penjelasan singkat jenis barang dalam kategori ini..."
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setCatModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit">Simpan kategori</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
