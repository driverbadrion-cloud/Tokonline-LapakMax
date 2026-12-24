import React, { useEffect, useState } from 'react';
import {
  Save,
  Upload,
  X,
  Plus,
  Sparkles,
  Loader2,
  RefreshCw,
  Share2,
  Trash2,
  Download,
  RotateCcw,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { COMPRESSION_PRESETS, compressImageFast } from '../lib/imageCompression';
import {
  buildWaLink,
  formatBytes,
  generateRandomPassword,
  getPublicCatalogUrl,
} from '../lib/utils';
import { StoreSetting } from '../types';

export const SettingsAdminView: React.FC = () => {
  const {
    settings,
    appUrl,
    saveSettings,
    updateAdminPassword,
    exportBackupData,
    importBackupData,
    resetDemoData,
    showToast,
  } = useStore();
  const [form, setForm] = useState<StoreSetting>(settings);
  const [newCategory, setNewCategory] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerPassword, setBuyerPassword] = useState(() => generateRandomPassword(8));
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const updateField = <K extends keyof StoreSetting>(key: K, value: StoreSetting[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleImageUpload = async (
    field: 'logo_image' | 'banner_image' | 'qris_image',
    preset: keyof typeof COMPRESSION_PRESETS,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    try {
      const result = await compressImageFast(file, COMPRESSION_PRESETS[preset]);
      updateField(field, result.dataUrl);
      showToast(
        `Gambar dikompres: ${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (${result.elapsedMs.toFixed(0)} ms)`,
        'success'
      );
    } catch {
      showToast('Gagal mengompres gambar', 'error');
    } finally {
      setUploadingField(null);
    }
  };

  const handleVideoUpload = async (
    slot: 'ad_video_1' | 'ad_video_2' | 'ad_video_3',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('Ukuran video maksimal 10 MB. Gunakan video pendek atau tempel link YouTube/MP4.', 'error');
      return;
    }
    setUploadingField(slot);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca video.'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/upload-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Upload file video langsung membutuhkan server backend. Pada hosting statis gratis (Vercel/Netlify), cukup tempel link YouTube atau MP4 langsung.'
        );
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah video.');
      updateField(slot, String(data.url));
      showToast('Video iklan berhasil diunggah', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah video.';
      showToast(msg, 'error');
    } finally {
      setUploadingField(null);
    }
  };

  const handleAddCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (form.categories.includes(trimmed)) {
      showToast('Kategori sudah ada', 'info');
      return;
    }
    updateField('categories', [...form.categories, trimmed].slice(0, 30));
    setNewCategory('');
  };

  const handleSuggestCategories = async () => {
    setSuggesting(true);
    try {
      const res = await fetch('/api/ai/suggest-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_name: form.store_name,
          tagline: form.tagline,
          existing_categories: form.categories,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Saran kategori AI membutuhkan server backend. Pada hosting statis gratis (Vercel/Netlify), silakan tambah kategori secara manual.'
        );
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyarankan kategori.');
      const suggested = Array.isArray(data.categories) ? (data.categories as string[]) : [];
      if (suggested.length === 0) {
        showToast('Tidak ada saran kategori baru', 'info');
        return;
      }
      const merged = Array.from(new Set([...form.categories, ...suggested])).slice(0, 30);
      updateField('categories', merged);
      showToast(`${suggested.length} kategori baru ditambahkan dari AI`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memanggil AI.';
      showToast(msg, 'error');
    } finally {
      setSuggesting(false);
    }
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSettings(form);
      if (newAdminPassword.trim()) {
        await updateAdminPassword(newAdminPassword.trim());
        setNewAdminPassword('');
        showToast('Pengaturan toko & password admin berhasil disimpan', 'success');
      } else {
        showToast('Semua pengaturan toko berhasil disimpan!', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = () => {
    const payload = exportBackupData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadangan-toko-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('File cadangan JSON berhasil diunduh', 'success');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importBackupData(text);
      showToast('Data toko berhasil dipulihkan dari file cadangan!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca file cadangan.';
      showToast(msg, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const shareCatalogUrl = getPublicCatalogUrl(appUrl, form.public_url);
  const shareAppUrl = shareCatalogUrl.replace('/?katalog=1', '');
  const shareOwnerWaLink = buildWaLink(
    buyerPhone,
    `Halo! Berikut akses aplikasi Toko Online & POS Anda:\nLink Aplikasi: ${shareAppUrl}\nLink Katalog Pembeli: ${shareCatalogUrl}\nPassword Admin Awal: ${buyerPassword}\n\nSilakan segera ganti password di menu Pengaturan.`
  );

  return (
    <form onSubmit={handleSaveAll} className="space-y-4 pb-10">
      {/* 1. Profil Toko */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-900">1. Profil Toko</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Toko</label>
            <input
              type="text"
              value={form.store_name}
              onChange={(e) => updateField('store_name', e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              WhatsApp Order (Utama)
            </label>
            <input
              type="tel"
              value={form.whatsapp}
              onChange={(e) => updateField('whatsapp', e.target.value)}
              placeholder="62812xxxxxxxx"
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Deskripsi / Tagline
            </label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => updateField('tagline', e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Toko</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => updateField('address', e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp CS</label>
            <input
              type="tel"
              value={form.cs_whatsapp}
              onChange={(e) => updateField('cs_whatsapp', e.target.value)}
              placeholder="62812xxxxxxxx"
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Link Katalog Publik (Tersimpan untuk Share WhatsApp)
            </label>
            <input
              type="url"
              value={form.public_url || ''}
              onChange={(e) => updateField('public_url', e.target.value)}
              placeholder="Contoh: https://tokoku.vercel.app/?katalog=1"
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-mono text-sky-800 focus:outline-none focus:border-sky-700"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Tempel alamat publik Vercel/Netlify atau hasil Publish Anda di sini. Semua tombol Share WA &amp; QR katalog otomatis memakai link ini di semua perangkat.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {form.logo_image && (
            <div className="relative w-14 h-14 rounded-2xl overflow-hidden bg-slate-100">
              <img src={form.logo_image} alt="Logo" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => updateField('logo_image', '')}
                className="absolute top-0.5 right-0.5 p-0.5 rounded-md bg-slate-900/75 text-white"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            {uploadingField === 'logo_image' ? 'Mengompres...' : 'Unggah Logo (maks 300×300)'}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload('logo_image', 'logo', e)}
              className="hidden"
            />
          </label>
        </div>
      </section>

      {/* 2. Kategori Produk */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">2. Kategori Produk</h3>
          <button
            type="button"
            onClick={handleSuggestCategories}
            disabled={suggesting}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold disabled:opacity-60"
          >
            {suggesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            🤖 Sarankan Kategori Otomatis dari Deskripsi (AI)
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {form.categories.map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-medium"
            >
              {cat}
              <button
                type="button"
                onClick={() =>
                  updateField(
                    'categories',
                    form.categories.filter((c) => c !== cat)
                  )
                }
                className="text-slate-400 hover:text-rose-600"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCategory();
              }
            }}
            placeholder="Tambah kategori baru..."
            className="flex-1 px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
          />
          <button
            type="button"
            onClick={handleAddCategory}
            className="inline-flex items-center gap-1 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Tambah
          </button>
        </div>
      </section>

      {/* 3. Pembayaran Bank & Ongkir */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">3. Pembayaran Bank &amp; Ongkir Standar</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bank</label>
            <input
              type="text"
              value={form.bank_name}
              onChange={(e) => updateField('bank_name', e.target.value)}
              placeholder="BCA / Mandiri / BRI"
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">No. Rekening</label>
            <input
              type="text"
              value={form.bank_number}
              onChange={(e) => updateField('bank_number', e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-mono focus:outline-none focus:border-sky-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Atas Nama</label>
            <input
              type="text"
              value={form.bank_holder}
              onChange={(e) => updateField('bank_holder', e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ongkir Standar (Rp)
            </label>
            <input
              type="number"
              min={0}
              value={form.ongkir}
              onChange={(e) => updateField('ongkir', Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-sky-700"
            />
          </div>
        </div>
      </section>

      {/* 4. QRIS */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">4. Pengaturan QRIS</h3>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Catatan / Instruksi QRIS
          </label>
          <textarea
            rows={2}
            value={form.qris_note}
            onChange={(e) => updateField('qris_note', e.target.value)}
            className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {form.qris_image && (
            <div className="relative w-28 h-28 rounded-2xl overflow-hidden bg-slate-100 p-1">
              <img src={form.qris_image} alt="Preview QRIS" className="w-full h-full object-contain" />
              <button
                type="button"
                onClick={() => updateField('qris_image', '')}
                className="absolute top-1 right-1 p-1 rounded-lg bg-slate-900/75 text-white"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            {uploadingField === 'qris_image' ? 'Mengompres...' : 'Unggah Foto QRIS'}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload('qris_image', 'qris', e)}
              className="hidden"
            />
          </label>
        </div>
      </section>

      {/* 5. Password Admin */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900">5. Password Admin</h3>
        <div className="max-w-sm">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Ganti Password Admin (kosongkan jika tidak diubah)
          </label>
          <input
            type="password"
            value={newAdminPassword}
            onChange={(e) => setNewAdminPassword(e.target.value)}
            placeholder="Password baru minimal 4 karakter"
            className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
          />
        </div>
      </section>

      {/* 6. Bagikan Aplikasi ke Owner Baru */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">
          6. Bagikan / Jual Aplikasi ke Owner Baru
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              No. WhatsApp Pembeli Aplikasi
            </label>
            <input
              type="tel"
              value={buyerPhone}
              onChange={(e) => setBuyerPhone(e.target.value)}
              placeholder="62812xxxxxxxx"
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password Awal
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={buyerPassword}
                onChange={(e) => setBuyerPassword(e.target.value)}
                className="flex-1 px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-mono focus:outline-none focus:border-sky-700"
              />
              <button
                type="button"
                onClick={() => setBuyerPassword(generateRandomPassword(8))}
                className="px-3 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Acak
              </button>
            </div>
          </div>
        </div>
        <a
          href={shareOwnerWaLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
          📲 Kirim Link Aplikasi &amp; Password via WA
        </a>
      </section>

      {/* 7. Video Iklan Katalog (3 Slot) */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">7. Video Iklan Katalog (Maks 3 Slot)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {(['ad_video_1', 'ad_video_2', 'ad_video_3'] as const).map((slot, idx) => (
            <div key={slot} className="bg-slate-50 rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Video Slot {idx + 1}</span>
                {form[slot] && (
                  <button
                    type="button"
                    onClick={() => updateField(slot, '')}
                    className="text-rose-600 hover:text-rose-700"
                    title="Hapus video"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={form[slot]}
                onChange={(e) => updateField(slot, e.target.value)}
                placeholder="Tempel link YouTube / MP4..."
                className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-[11px] focus:outline-none focus:border-sky-700"
              />
              <label className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <Upload className="w-3 h-3" />
                {uploadingField === slot ? 'Mengunggah...' : form[slot] ? 'Ganti Video' : 'Upload MP4/WebM'}
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => handleVideoUpload(slot, e)}
                  className="hidden"
                />
              </label>
              {form[slot] && !form[slot].includes('youtu') && (
                <video
                  src={form[slot]}
                  controls
                  preload="metadata"
                  className="w-full aspect-video rounded-xl bg-slate-900 object-cover"
                />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 8. Banner Utama & Catatan Preloved */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-900">
          8. Banner Utama &amp; Tulisan Khusus Barang Preloved
        </h3>
        <div className="space-y-2">
          {form.banner_image && (
            <div className="relative rounded-2xl overflow-hidden bg-slate-100 max-h-48">
              <img
                src={form.banner_image}
                alt="Preview Banner"
                className="w-full h-44 object-cover"
              />
              <button
                type="button"
                onClick={() => updateField('banner_image', '')}
                className="absolute top-2 right-2 p-1.5 rounded-xl bg-slate-900/75 text-white text-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            {uploadingField === 'banner_image'
              ? 'Mengompres...'
              : 'Unggah Banner Utama (maks 1200×600)'}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload('banner_image', 'banner', e)}
              className="hidden"
            />
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tulisan Khusus Barang Preloved
          </label>
          <textarea
            rows={2}
            value={form.preloved_note}
            onChange={(e) => updateField('preloved_note', e.target.value)}
            placeholder="Catatan otomatis yang tampil di produk preloved/bekas..."
            className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
          />
        </div>
      </section>

      {/* 9. Cadangan Data Lokal (Tanpa Firebase) */}
      <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3.5">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            9. Cadangan &amp; Pemulihan Data (Penyimpanan Lokal)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Semua produk, pesanan, dan pengaturan tersimpan langsung di perangkat/browser ini tanpa Firebase. Unduh cadangan JSON secara berkala agar aman atau untuk dipindah ke HP/komputer lain.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Cadangan (JSON)
          </button>

          <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5" />
            Pulihkan dari File JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Data Awal
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setConfirmReset(false);
                  showToast('Data toko dikembalikan ke contoh awal', 'info');
                }}
                className="px-3.5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Ya, Reset Sekarang
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </section>

      <button
        type="submit"
        disabled={saving}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-colors disabled:opacity-60"
      >
        <Save className="w-4 h-4" />
        {saving ? 'Menyimpan Semua Pengaturan...' : 'Simpan Semua Pengaturan Toko'}
      </button>
    </form>
  );
};
