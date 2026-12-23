import React, { useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Share2,
  X,
  Upload,
  Sparkles,
  Loader2,
  Copy,
  ExternalLink,
  Database,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { COMPRESSION_PRESETS, compressImageFast } from '../lib/imageCompression';
import { buildWaLink, formatBytes, formatRp, getPublicCatalogUrl, normalizeDirectImageUrl } from '../lib/utils';
import { AiPriceEstimate, BADGE_OPTIONS, Product } from '../types';
import { AppImage } from './AppImage';

export const ProductsAdminView: React.FC = () => {
  const {
    products,
    usingDemoProducts,
    settings,
    appUrl,
    addProduct,
    updateProduct,
    deleteProduct,
    seedDemoCatalog,
    showToast,
  } = useStore();

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [shareProduct, setShareProduct] = useState<Product | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [category, setCategory] = useState(settings.categories[0] || 'Umum');
  const [badge, setBadge] = useState('Ready');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('10');
  const [image, setImage] = useState('');
  const [imageMode, setImageMode] = useState<'upload' | 'url'>('upload');
  const [ecoCompress, setEcoCompress] = useState(true);
  const [compressInfo, setCompressInfo] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);

  // AI Price Estimation states
  const [aiLoading, setAiLoading] = useState(false);
  const [aiEstimate, setAiEstimate] = useState<AiPriceEstimate | null>(null);
  const [aiError, setAiError] = useState('');

  const openAddModal = () => {
    setEditingProduct(null);
    setName('');
    setCategory(settings.categories[0] || 'Umum');
    setBadge('Ready');
    setPrice('');
    setStock('10');
    setImage('');
    setCompressInfo('');
    setAiEstimate(null);
    setAiError('');
    setImageMode('upload');
    setShowFormModal(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setName(product.name);
    setCategory(product.category || settings.categories[0] || 'Umum');
    setBadge(product.badge || 'Ready');
    setPrice(String(product.price));
    setStock(String(product.stock));
    setImage(product.image);
    setCompressInfo('');
    setAiEstimate(null);
    setAiError('');
    setImageMode(product.image.startsWith('data:') ? 'upload' : 'url');
    setShowFormModal(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const preset = ecoCompress ? COMPRESSION_PRESETS.productEco : COMPRESSION_PRESETS.product;
      const result = await compressImageFast(file, preset);
      setImage(result.dataUrl);
      const formatLabel = result.dataUrl.startsWith('data:image/webp') ? 'WebP' : 'JPEG';
      setCompressInfo(
        `${formatLabel} ${result.width}×${result.height} · ${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (hemat ${result.savingsPercent}%, ${result.elapsedMs.toFixed(0)} ms · 0 kuota AI)`
      );
      showToast('Foto diunggah & dikompres di browser (tanpa kuota AI)', 'success');
    } catch (err) {
      console.error(err);
      showToast('Gagal mengompres foto produk', 'error');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleEstimatePrice = async () => {
    if (!image && !name.trim()) {
      showToast('Unggah foto atau isi nama produk terlebih dahulu', 'info');
      return;
    }
    setAiLoading(true);
    setAiError('');
    setAiEstimate(null);
    try {
      const res = await fetch('/api/ai/estimate-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image,
          name: name.trim(),
          category,
          badge,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memperkirakan harga.');
      }
      setAiEstimate(data as AiPriceEstimate);
      showToast('Estimasi harga pasar berhasil ditemukan', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.';
      setAiError(msg);
      showToast(msg, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Nama produk wajib diisi', 'error');
      return;
    }
    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      showToast('Harga produk tidak valid', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category: category.trim(),
        badge: badge.trim() || 'Ready',
        price: Math.round(priceNum),
        stock: Math.max(0, Math.round(Number(stock) || 0)),
        image: image.trim(),
      };
      if (editingProduct && !usingDemoProducts) {
        await updateProduct(editingProduct.id, payload);
        showToast('Produk berhasil diperbarui', 'success');
      } else {
        await addProduct(payload);
        showToast('Produk baru berhasil ditambahkan', 'success');
      }
      setShowFormModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan produk.';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return;
    try {
      await deleteProduct(confirmDelete.id);
      showToast(`${confirmDelete.name} berhasil dihapus`, 'success');
      setConfirmDelete(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus produk.';
      showToast(msg, 'error');
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDemoCatalog();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data awal.';
      showToast(msg, 'error');
    } finally {
      setSeeding(false);
    }
  };

  const catalogUrl = getPublicCatalogUrl(appUrl);
  const shareText = shareProduct
    ? `*${shareProduct.name}*\nHarga: ${formatRp(shareProduct.price)}\nKategori: ${shareProduct.category}\nStatus: ${shareProduct.badge}\nStok: ${shareProduct.stock}\n\nPesan sekarang di ${settings.store_name}:\n${catalogUrl}`
    : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-3xl p-4 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Manajemen Produk</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Total {products.length} produk {usingDemoProducts ? '(tampilan awal — belum disimpan ke database)' : 'aktif di database'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {usingDemoProducts && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition-colors disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Menyimpan...' : 'Muat Katalog Awal (5 Produk)'}
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tambah Produk Baru
          </button>
        </div>
      </div>

      {/* Product List */}
      <div className="bg-white rounded-3xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Produk</th>
                <th className="py-3 px-3 hidden sm:table-cell">Kategori</th>
                <th className="py-3 px-3 hidden md:table-cell">Badge</th>
                <th className="py-3 px-3">Harga</th>
                <th className="py-3 px-3">Stok</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        <AppImage src={p.image} alt={p.name} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate max-w-[180px] sm:max-w-[260px]">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-slate-400 sm:hidden">
                          {p.category} · {p.badge}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-600 hidden sm:table-cell">{p.category}</td>
                  <td className="py-3 px-3 hidden md:table-cell">
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium">
                      {p.badge}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-bold text-sky-800 tabular-nums whitespace-nowrap">
                    {formatRp(p.price)}
                  </td>
                  <td className="py-3 px-3 tabular-nums">
                    <span
                      className={`font-semibold ${
                        p.stock <= 0
                          ? 'text-rose-600'
                          : p.stock <= 3
                            ? 'text-amber-600'
                            : 'text-emerald-700'
                      }`}
                    >
                      {p.stock}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShareProduct(p)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition-colors"
                        title="Bagikan Produk"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-sky-50 text-slate-600 hover:text-sky-700 transition-colors"
                        title="Edit Produk"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(p)}
                        disabled={usingDemoProducts}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 transition-colors disabled:opacity-40"
                        title="Hapus Produk"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
              <h3 className="text-sm font-bold text-slate-900">
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Produk *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Tas Ransel Kanvas Anti Air"
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
                  >
                    {Array.from(new Set([...settings.categories, category].filter(Boolean))).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Badge / Kondisi
                  </label>
                  <select
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
                  >
                    {BADGE_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Image Upload / URL */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Foto Produk</label>
                  <div className="flex gap-1 bg-slate-100 p-0.5 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setImageMode('upload')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                        imageMode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      Upload Kompres
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageMode('url')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                        imageMode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      Tempel Link
                    </button>
                  </div>
                </div>

                {imageMode === 'upload' ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-emerald-700 font-semibold">
                        ✓ Upload manual 100% gratis (0 kuota AI)
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={ecoCompress}
                          onChange={(e) => setEcoCompress(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        Mode Hemat Ekstra (360×360 WebP)
                      </label>
                    </div>
                    <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-600 transition-colors">
                      {compressing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-sky-700" />
                          Mengompres di browser...
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-sky-700" />
                          {ecoCompress
                            ? 'Pilih Foto Manual (kompres hemat maks 360×360)'
                            : 'Pilih Foto Manual (standar maks 500×500)'}
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadImage}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={image}
                      onChange={(e) => setImage(normalizeDirectImageUrl(e.target.value))}
                      placeholder="Tempel link gambar / Google Drive share link..."
                      className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
                    />
                    <p className="text-[11px] text-slate-500">
                      Paling hemat kuota database &amp; 0 kuota AI. Link Google Drive otomatis diubah ke tautan gambar langsung.
                    </p>
                  </div>
                )}

                {compressInfo && (
                  <p className="text-[11px] text-emerald-700 font-medium">{compressInfo}</p>
                )}

                {(image || name.trim()) && (
                  <div className="flex items-center gap-3 pt-1">
                    {image && (
                      <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 shrink-0">
                        <AppImage src={image} alt="Preview" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleEstimatePrice}
                      disabled={aiLoading}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
                    >
                      {aiLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      {aiLoading ? 'Menganalisis Harga...' : '🤖 Perkirakan Harga Baru & Bekas (AI)'}
                    </button>
                  </div>
                )}

                {aiError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-2.5 text-xs text-rose-800">
                    <p className="leading-relaxed">{aiError}</p>
                    {name.trim() && (
                      <div className="space-y-1.5 pt-1 border-t border-rose-200/70">
                        <p className="text-[11px] font-semibold text-rose-900">
                          Cek harga pasar manual di marketplace:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <a
                            href={`https://shopee.co.id/search?keyword=${encodeURIComponent(name.trim())}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Shopee
                          </a>
                          <a
                            href={`https://www.tokopedia.com/search?st=product&q=${encodeURIComponent(name.trim())}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Tokopedia
                          </a>
                          <a
                            href={`https://www.olx.co.id/items/q-${encodeURIComponent(name.trim().replace(/\s+/g, '-'))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
                          >
                            <ExternalLink className="w-3 h-3" />
                            OLX (Bekas)
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {aiEstimate && (
                  <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 space-y-3">
                    <div>
                      <p className="text-[11px] font-bold text-sky-900">
                        Produk Dikenali: {aiEstimate.recognized_product}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {aiEstimate.used_search
                          ? 'Sumber: Pencarian Web Langsung (Google Search)'
                          : 'Estimasi AI langsung (pencarian web sedang dibatasi kuota)'}
                        {aiEstimate.cached ? ' · Cache' : ''}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {/* Harga Baru */}
                      <div className="bg-white rounded-xl p-2.5 border border-sky-200/80 space-y-1.5">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                          Harga Baru
                        </span>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatRp(aiEstimate.new_price_min)} – {formatRp(aiEstimate.new_price_max)}
                        </p>
                        <p className="text-sm font-extrabold text-sky-800 tabular-nums">
                          {formatRp(aiEstimate.new_suggested_price)}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setPrice(String(aiEstimate.new_suggested_price));
                            showToast('Harga BARU saran AI diterapkan', 'success');
                          }}
                          className="w-full py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold transition-colors"
                        >
                          Pakai Harga Baru
                        </button>
                      </div>

                      {/* Harga Bekas / Preloved */}
                      <div className="bg-white rounded-xl p-2.5 border border-amber-200 space-y-1.5">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Harga Bekas / Preloved
                        </span>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatRp(aiEstimate.used_price_min)} – {formatRp(aiEstimate.used_price_max)}
                        </p>
                        <p className="text-sm font-extrabold text-amber-700 tabular-nums">
                          {formatRp(aiEstimate.used_suggested_price)}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setPrice(String(aiEstimate.used_suggested_price));
                            showToast('Harga BEKAS saran AI diterapkan', 'success');
                          }}
                          className="w-full py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors"
                        >
                          Pakai Harga Bekas
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed">{aiEstimate.note}</p>

                    {aiEstimate.sources.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-semibold text-slate-500">Referensi Sumber:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {aiEstimate.sources.map((src, i) => (
                            <a
                              key={i}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-sky-200 text-[10px] text-sky-800 hover:underline max-w-[210px] truncate"
                            >
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{src.title}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Harga (Rp) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="85000"
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-sky-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Stok
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-sky-700"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving || compressing}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : editingProduct ? 'Simpan Perubahan' : 'Simpan Produk Baru'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">Hapus Produk?</h3>
            <p className="text-xs text-slate-600">
              Produk <strong>{confirmDelete.name}</strong> akan dihapus permanen dari katalog dan POS.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="flex-1 py-2.5 rounded-2xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Product Modal */}
      {shareProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Bagikan Produk</h3>
              <button
                type="button"
                onClick={() => setShareProduct(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <pre className="whitespace-pre-wrap bg-slate-50 rounded-2xl p-3 text-xs text-slate-700 font-sans border border-slate-200">
                {shareText}
              </pre>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(shareText);
                    showToast('Teks produk disalin', 'success');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin Teks
                </button>
                <a
                  href={buildWaLink('', shareText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold text-center"
                >
                  Share WA
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
