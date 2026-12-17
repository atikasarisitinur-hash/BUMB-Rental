import * as React from 'react';
import { Plus, QrCode, Save, ScrollText, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { readAndCompressImageFile } from '../../lib/imageUpload.ts';
import type { RentalPolicy, SopRule } from '../../types/bumb.ts';
import { Button } from '../ui/button.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

export function AdminSopView({
  onFeedback,
}: {
  onFeedback: (fb: FeedbackModalState) => void;
}) {
  const { appUser } = useAuth();
  const isAdmin = appUser?.role === 'ADMIN';

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const [title, setTitle] = React.useState('SOP & Regulasi Penyewaan BUMB RENTAL');
  const [summary, setSummary] = React.useState('');
  const [pickupLeadDays, setPickupLeadDays] = React.useState(1);
  const [returnGraceDays, setReturnGraceDays] = React.useState(1);
  const [identityCardRequired, setIdentityCardRequired] = React.useState(true);
  const [identityRuleText, setIdentityRuleText] = React.useState('');
  const [minDpPercent, setMinDpPercent] = React.useState(50);
  const [lateFeePerDay, setLateFeePerDay] = React.useState(25000);
  const [lateFeeRuleText, setLateFeeRuleText] = React.useState('');
  const [damagePolicyText, setDamagePolicyText] = React.useState('');
  const [paymentInstructions, setPaymentInstructions] = React.useState('');

  // Dynamic QRIS & COD Settings
  const [qrisImageUrl, setQrisImageUrl] = React.useState<string>('');
  const [qrisLabel, setQrisLabel] = React.useState('QRIS BUMB RENTAL Studio');
  const [bankAccountInfo, setBankAccountInfo] = React.useState(
    'Bank Mandiri 135-00-1928374-5 a.n. BUMB Rental Studio'
  );
  const [codEnabled, setCodEnabled] = React.useState(true);
  const [codRuleText, setCodRuleText] = React.useState(
    'Pembayaran COD / tunai di lokasi saat pengambilan barang (H-1) dengan membawa kartu identitas asli.'
  );
  const [uploadingQris, setUploadingQris] = React.useState(false);

  const [rulesJson, setRulesJson] = React.useState<SopRule[]>([]);

  const loadSop = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ policy: RentalPolicy | null }>('/api/sop');
      if (res.policy) {
        const p = res.policy;
        setTitle(p.title);
        setSummary(p.summary);
        setPickupLeadDays(p.pickupLeadDays);
        setReturnGraceDays(p.returnGraceDays);
        setIdentityCardRequired(p.identityCardRequired);
        setIdentityRuleText(p.identityRuleText);
        setMinDpPercent(p.minDpPercent);
        setLateFeePerDay(p.lateFeePerDay);
        setLateFeeRuleText(p.lateFeeRuleText);
        setDamagePolicyText(p.damagePolicyText);
        setPaymentInstructions(p.paymentInstructions);
        setQrisImageUrl(p.qrisImageUrl || '');
        setQrisLabel(p.qrisLabel || 'QRIS BUMB RENTAL Studio');
        setBankAccountInfo(
          p.bankAccountInfo || 'Bank Mandiri 135-00-1928374-5 a.n. BUMB Rental Studio'
        );
        setCodEnabled(p.codEnabled ?? true);
        setCodRuleText(
          p.codRuleText ||
            'Pembayaran COD / tunai di lokasi saat pengambilan barang (H-1) dengan membawa kartu identitas asli.'
        );
        setRulesJson(Array.isArray(p.rulesJson) ? p.rulesJson : []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadSop();
  }, [loadSop]);

  const handleQrisFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQris(true);
    try {
      const dataUrl = await readAndCompressImageFile(file, 1000);
      setQrisImageUrl(dataUrl);
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'QRIS / GAGAL UNGGAH',
        title: 'File QRIS tidak dapat diproses',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setUploadingQris(false);
      e.target.value = '';
    }
  };

  const addClause = () => {
    const nextNum = rulesJson.length + 1;
    setRulesJson((prev) => [
      ...prev,
      {
        id: `sop-${Date.now()}`,
        code: `SOP-${String(nextNum).padStart(2, '0')}`,
        title: '',
        description: '',
      },
    ]);
  };

  const updateClause = (idx: number, field: keyof SopRule, value: string) => {
    setRulesJson((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const removeClause = (idx: number) => {
    setRulesJson((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      await apiFetch('/api/admin/sop', {
        method: 'PUT',
        body: JSON.stringify({
          title,
          summary,
          pickupLeadDays,
          returnGraceDays,
          identityCardRequired,
          identityRuleText,
          minDpPercent,
          lateFeePerDay,
          lateFeeRuleText,
          damagePolicyText,
          paymentInstructions,
          qrisImageUrl: qrisImageUrl.trim() || null,
          qrisLabel,
          bankAccountInfo,
          codEnabled,
          codRuleText,
          rulesJson: rulesJson.filter((r) => r.title.trim() || r.description.trim()),
        }),
      });
      await loadSop();
      onFeedback({
        open: true,
        kicker: 'SOP & QRIS / TERSIMPAN',
        title: 'Pengaturan SOP, QRIS & Pembayaran diperbarui',
        description:
          'QRIS, nomor rekening, opsi COD/DP, jadwal H-1/H+1, denda, dan seluruh klausul langsung aktif di Portal Pelanggan.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'SOP & REGULASI / GAGAL',
        title: 'Gagal menyimpan perubahan SOP',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-8 text-xs text-[#6C6B84] dark:border-[#2D3049] dark:bg-[#181A2A] dark:text-[#9190AB]">
        Memuat konfigurasi SOP, Pembayaran &amp; QRIS...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            Tata Kelola / Kebijakan &amp; Metode Pembayaran
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">
            SOP, Regulasi &amp; Pengaturan QRIS
          </h1>
          <p className="mt-1 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
            Aturan jadwal, denda, rekening transfer, gambar QRIS, dan kebijakan COD yang
            disimpan di sini otomatis tampil secara real-time di halaman bayar pelanggan.
          </p>
        </div>
        {!isAdmin ? (
          <span className="rounded-md border border-[#DFBCEF] bg-[#FAF0F6] px-3 py-1 text-xs font-semibold text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B] dark:text-[#DFBCEF]">
            Mode Baca (Perubahan khusus Admin)
          </span>
        ) : null}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* General Info & Schedule Rules */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-[#E5DFF2] bg-white/95 p-6 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.1em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              <ScrollText className="h-4 w-4" />
              <span>Identitas &amp; Jadwal SOP</span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Judul Dokumen SOP</label>
              <Input
                disabled={!isAdmin}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Ringkasan Umum</label>
              <Textarea
                disabled={!isAdmin}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Ambil Barang (H-berapa)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={7}
                  disabled={!isAdmin}
                  value={pickupLeadDays}
                  onChange={(e) => setPickupLeadDays(Math.max(0, Number(e.target.value)))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Batas Kembali (H+berapa)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={7}
                  disabled={!isAdmin}
                  value={returnGraceDays}
                  onChange={(e) => setReturnGraceDays(Math.max(0, Number(e.target.value)))}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 rounded-lg border border-[#E5DFF2] p-3 text-xs font-medium dark:border-[#2D3049]">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={identityCardRequired}
                onChange={(e) => setIdentityCardRequired(e.target.checked)}
                className="h-4 w-4 accent-[#4A497A] dark:accent-[#8E89E6]"
              />
              <span>Wajib menunjukkan / menitipkan kartu identitas asli (KTP/SIM/KTM)</span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Ketentuan Kartu Identitas
              </label>
              <Textarea
                disabled={!isAdmin}
                value={identityRuleText}
                onChange={(e) => setIdentityRuleText(e.target.value)}
              />
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-[#E5DFF2] bg-white/95 p-6 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
            <p className="text-xs font-semibold tracking-[0.1em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
              Ketentuan DP, Denda &amp; Kerusakan
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Minimal DP Setelah Disetujui (%)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isAdmin}
                  value={minDpPercent}
                  onChange={(e) =>
                    setMinDpPercent(Math.min(100, Math.max(0, Number(e.target.value))))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Denda Keterlambatan / Hari (Rp)
                </label>
                <Input
                  type="number"
                  min={0}
                  disabled={!isAdmin}
                  value={lateFeePerDay}
                  onChange={(e) => setLateFeePerDay(Math.max(0, Number(e.target.value)))}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Instruksi Pembayaran Umum
              </label>
              <Textarea
                disabled={!isAdmin}
                value={paymentInstructions}
                onChange={(e) => setPaymentInstructions(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Penjelasan Aturan Denda Keterlambatan
              </label>
              <Textarea
                disabled={!isAdmin}
                value={lateFeeRuleText}
                onChange={(e) => setLateFeeRuleText(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Kebijakan Kerusakan &amp; Kehilangan
              </label>
              <Textarea
                disabled={!isAdmin}
                value={damagePolicyText}
                onChange={(e) => setDamagePolicyText(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Dedicated Dynamic QRIS, Bank & COD Settings */}
        <div className="rounded-xl border border-[#D5CCF0] bg-white/95 p-6 space-y-5 dark:border-[#3C4063] dark:bg-[#181A2A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              <QrCode className="h-4 w-4" />
              <span>Pengaturan Metode Bayar: Transfer, QRIS &amp; COD</span>
            </div>
            <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
              Dapat diubah Admin sewaktu-waktu
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Informasi Rekening Transfer Resmi
                </label>
                <Input
                  disabled={!isAdmin}
                  value={bankAccountInfo}
                  onChange={(e) => setBankAccountInfo(e.target.value)}
                  placeholder="Contoh: Bank Mandiri 135-00-1928374-5 a.n. BUMB Rental Studio"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Label Merchant QRIS
                  </label>
                  <Input
                    disabled={!isAdmin}
                    value={qrisLabel}
                    onChange={(e) => setQrisLabel(e.target.value)}
                    placeholder="QRIS BUMB RENTAL Studio"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Unggah File QRIS (PNG/JPG/WEBP)
                  </label>
                  <label
                    className={`flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#4A497A]/50 bg-[#F8F5FC] px-3 text-xs font-semibold text-[#4A497A] transition-colors dark:border-[#8E89E6]/50 dark:bg-[#212438] dark:text-[#B9B4F4] ${
                      isAdmin
                        ? 'cursor-pointer hover:bg-[#EFE8FB]'
                        : 'opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingQris ? 'Memproses...' : 'Pilih / Ganti Gambar QRIS'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={!isAdmin || uploadingQris}
                      onChange={handleQrisFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-semibold">
                    Atau Tautan Gambar QRIS (HTTPS URL)
                  </label>
                  {isAdmin && qrisImageUrl ? (
                    <button
                      type="button"
                      onClick={() => setQrisImageUrl('')}
                      className="text-xs font-semibold text-[#8B2B2B] hover:underline cursor-pointer dark:text-[#F0AAAA]"
                    >
                      Hapus QRIS
                    </button>
                  ) : null}
                </div>
                <Input
                  disabled={!isAdmin}
                  value={qrisImageUrl.startsWith('data:image/') ? '' : qrisImageUrl}
                  onChange={(e) => setQrisImageUrl(e.target.value)}
                  placeholder={
                    qrisImageUrl.startsWith('data:image/')
                      ? 'Gambar QRIS diunggah dari perangkat (tersimpan)'
                      : 'https://...'
                  }
                />
              </div>

              <div className="space-y-2.5 border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
                <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={codEnabled}
                    onChange={(e) => setCodEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#4A497A] dark:accent-[#8E89E6]"
                  />
                  <span>Aktifkan opsi pembayaran COD (Tunai di Lokasi saat Ambil)</span>
                </label>
                <Textarea
                  disabled={!isAdmin || !codEnabled}
                  value={codRuleText}
                  onChange={(e) => setCodRuleText(e.target.value)}
                  placeholder="Ketentuan khusus COD..."
                />
              </div>
            </div>

            {/* Live QRIS Customer Preview */}
            <div className="lg:col-span-5 rounded-xl border border-[#E5DFF2] bg-gradient-to-br from-[#FDF2F7] via-[#F4F6FD] to-[#EFFBF4] p-5 text-center space-y-3 dark:border-[#2D3049] dark:bg-none dark:bg-[#212438]">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                Preview Tampilan Pelanggan
              </p>
              <p className="text-sm font-semibold">{qrisLabel || 'QRIS BUMB RENTAL Studio'}</p>
              {qrisImageUrl ? (
                <div className="mx-auto max-w-[230px] overflow-hidden rounded-lg border border-[#E5DFF2] bg-white p-2.5 shadow-xs dark:border-[#2D3049]">
                  <img
                    src={qrisImageUrl}
                    alt={qrisLabel || 'QRIS BUMB RENTAL'}
                    className="mx-auto aspect-square w-full object-contain"
                  />
                </div>
              ) : (
                <div className="mx-auto flex aspect-square max-w-[210px] flex-col items-center justify-center rounded-lg border border-dashed border-[#DCD6EC] bg-white/80 p-4 text-xs text-[#6C6B84] dark:border-[#3C4063] dark:bg-[#181A2A] dark:text-[#9190AB]">
                  <QrCode className="mb-2 h-8 w-8 opacity-50" />
                  <span>Belum ada gambar QRIS diunggah.</span>
                </div>
              )}
              <p className="text-[11px] text-[#4D4C66] dark:text-[#C2C0D6]">
                {bankAccountInfo}
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic Clauses */}
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-6 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Klausul Peraturan Terstruktur</h2>
              <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                Tambahkan atau sesuaikan pasal peraturan yang tampil di halaman SOP pelanggan.
              </p>
            </div>
            {isAdmin ? (
              <Button type="button" size="sm" variant="secondary" onClick={addClause}>
                <Plus className="h-4 w-4" />
                Tambah Klausul
              </Button>
            ) : null}
          </div>

          <div className="space-y-3">
            {rulesJson.map((rule, idx) => (
              <div
                key={rule.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/70 p-4 dark:border-[#2D3049] dark:bg-[#212438]"
              >
                <div className="md:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold">Kode</label>
                  <Input
                    disabled={!isAdmin}
                    value={rule.code}
                    onChange={(e) => updateClause(idx, 'code', e.target.value)}
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="mb-1 block text-[11px] font-semibold">Judul Aturan</label>
                  <Input
                    disabled={!isAdmin}
                    placeholder="Contoh: Jaminan Identitas Asli"
                    value={rule.title}
                    onChange={(e) => updateClause(idx, 'title', e.target.value)}
                  />
                </div>
                <div className="md:col-span-5">
                  <label className="mb-1 block text-[11px] font-semibold">Penjelasan</label>
                  <Input
                    disabled={!isAdmin}
                    placeholder="Jelaskan ketentuan & sanksi apabila dilanggar..."
                    value={rule.description}
                    onChange={(e) => updateClause(idx, 'description', e.target.value)}
                  />
                </div>
                <div className="md:col-span-1 flex items-end justify-end">
                  {isAdmin ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => removeClause(idx)}
                      aria-label="Hapus klausul"
                    >
                      <Trash2 className="h-4 w-4 text-[#8B2B2B] dark:text-[#F0AAAA]" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>

        {isAdmin ? (
          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan SOP & QRIS'}
            </Button>
          </div>
        ) : null}
      </form>
    </div>
  );
}
