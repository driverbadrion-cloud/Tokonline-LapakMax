import React, { useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  MessageCircle,
  Share2,
  CreditCard,
  RotateCcw,
  PackageCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DEFAULT_PRELOVED_NOTE } from '../lib/defaultData';
import {
  buildWaLink,
  calcDiscountPercent,
  extractYouTubeEmbedUrl,
  formatRp,
  getCartItemKey,
  isImportProduct,
  isPrelovedProduct,
} from '../lib/utils';
import { Product } from '../types';
import { AppImage } from './AppImage';
import { ShareCatalogModal } from './ShareCatalogModal';
import { CheckoutModal } from './CheckoutModal';
import { ProductDetailModal } from './ProductDetailModal';
import { OrderTrackingModal } from './OrderTrackingModal';

export const StorefrontView: React.FC = () => {
  const {
    settings,
    products,
    productsLoaded,
    cart,
    cartCount,
    cartSubtotal,
    addToCart,
    updateCartQty,
    removeFromCart,
    isCatalogOnlyMode,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('Semua');
  const [quickFilter, setQuickFilter] = useState<'none' | 'preloved' | 'impor'>('none');
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [showTrackingModal, setShowTrackingModal] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  const adVideos = useMemo(() => {
    return [settings.ad_video_1, settings.ad_video_2, settings.ad_video_3]
      .map((v) => String(v || '').trim())
      .filter(Boolean);
  }, [settings.ad_video_1, settings.ad_video_2, settings.ad_video_3]);

  const categories = useMemo(() => {
    const merged = new Set<string>(['Semua']);
    settings.categories.forEach((c) => {
      if (c && c.trim()) merged.add(c.trim());
    });
    products.forEach((p) => {
      if (p.category && p.category.trim()) merged.add(p.category.trim());
    });
    return Array.from(merged);
  }, [settings.categories, products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (quickFilter === 'preloved' && !isPrelovedProduct(product)) return false;
      if (quickFilter === 'impor' && !isImportProduct(product)) return false;
      if (quickFilter === 'none' && activeCategory !== 'Semua' && product.category !== activeCategory) {
        return false;
      }
      if (q) {
        const hay = `${product.name} ${product.category} ${product.badge}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, searchQuery, activeCategory, quickFilter]);

  const resetFilters = () => {
    setSearchQuery('');
    setActiveCategory('Semua');
    setQuickFilter('none');
  };

  const prelovedText = settings.preloved_note?.trim() || DEFAULT_PRELOVED_NOTE;
  const csPhone = settings.cs_whatsapp || settings.whatsapp;

  return (
    <div className={`space-y-5 ${isCatalogOnlyMode ? 'max-w-7xl mx-auto px-3 sm:px-5 py-4 pb-24' : 'pb-20'}`}>
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-800 via-sky-700 to-emerald-700 text-white shadow-sm">
        {settings.banner_image && (
          <img
            src={settings.banner_image}
            alt={settings.store_name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-sky-900/50 to-sky-900/35" />

        <div className="relative p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-[11px] font-semibold tracking-wide text-white">
              ✨ Selamat Datang
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTrackingModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                <span>📦 Cek Pesanan</span>
              </button>
              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>📢 Share Katalog via WA</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            {settings.logo_image ? (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-white p-1 shrink-0 shadow-md">
                <AppImage
                  src={settings.logo_image}
                  alt={`Logo ${settings.store_name}`}
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center shrink-0">
                <ShoppingBag className="w-7 h-7 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                {settings.store_name}
              </h1>
              {settings.tagline && (
                <p className="mt-1 text-xs sm:text-sm text-sky-50/90 max-w-2xl line-clamp-2">
                  {settings.tagline}
                </p>
              )}
            </div>
          </div>

          {/* Search bar */}
          <div className="max-w-2xl">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama produk, kategori, atau label..."
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white text-slate-900 placeholder:text-slate-400 text-xs sm:text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs text-sky-100/95">
            {settings.address && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                {settings.address}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-medium text-white">
              <CreditCard className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
              💳 QRIS, Bank &amp; Bukti Bayar Ready
            </span>
          </div>
        </div>
      </section>

      {/* Ad Videos (only rendered when filled) */}
      {adVideos.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold text-slate-700 px-1">Video Promo Toko</h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {adVideos.map((videoUrl, idx) => {
              const ytEmbed = extractYouTubeEmbedUrl(videoUrl);
              return (
                <div
                  key={`${videoUrl}-${idx}`}
                  className="shrink-0 w-[280px] sm:w-[340px] aspect-video rounded-2xl overflow-hidden bg-slate-900 shadow-sm"
                >
                  {ytEmbed ? (
                    <iframe
                      src={ytEmbed}
                      title={`Video iklan ${idx + 1}`}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={videoUrl}
                      controls
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Content + Cart Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: Filters + Product Grid */}
        <div className="space-y-4 min-w-0">
          {/* Quick Filters & Category Bar */}
          <div className="bg-white rounded-3xl p-3.5 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (quickFilter === 'preloved') {
                    setQuickFilter('none');
                  } else {
                    setQuickFilter('preloved');
                    setActiveCategory('Semua');
                  }
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  quickFilter === 'preloved'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                🔎 Preloved
              </button>
              <button
                type="button"
                onClick={() => {
                  if (quickFilter === 'impor') {
                    setQuickFilter('none');
                  } else {
                    setQuickFilter('impor');
                    setActiveCategory('Semua');
                  }
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  quickFilter === 'impor'
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                ✈️ Barang Impor
              </button>
              {(quickFilter !== 'none' || activeCategory !== 'Semua' || searchQuery) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
              <span className="ml-auto text-[11px] text-slate-400 tabular-nums">
                {filteredProducts.length} produk
              </span>
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              {categories.map((cat) => {
                const isActive = quickFilter === 'none' && activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat);
                      setQuickFilter('none');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-sky-700 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Grid */}
          {!productsLoaded ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="bg-white rounded-2xl overflow-hidden shadow-sm animate-pulse">
                  <div className="aspect-square bg-slate-200" />
                  <div className="p-3 space-y-2">
                    <div className="h-2.5 bg-slate-200 rounded w-1/2" />
                    <div className="h-3.5 bg-slate-200 rounded w-full" />
                    <div className="h-4 bg-slate-200 rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center shadow-sm space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Barang Tidak Ditemukan</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Tidak ada produk yang cocok dengan pencarian atau filter yang dipilih.
                </p>
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 transition-colors"
              >
                Tampilkan Semua Barang
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
              {filteredProducts.map((product) => {
                const isPreloved = isPrelovedProduct(product);
                const outOfStock = product.stock <= 0;
                const lowStock = product.stock > 0 && product.stock <= 3;
                const discountPct = calcDiscountPercent(product.price, product.original_price);
                const hasVariants = Boolean(product.variants && product.variants.length > 0);
                return (
                  <article
                    key={product.id}
                    onClick={() => setDetailProduct(product)}
                    className="bg-white rounded-2xl shadow-sm overflow-hidden flex flex-col cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="relative aspect-square bg-slate-100 overflow-hidden">
                      <AppImage
                        src={product.image}
                        alt={product.name}
                        fallbackLabel={product.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
                        {product.badge && (
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold shadow-sm ${
                              isPreloved
                                ? 'bg-amber-600 text-white'
                                : product.badge.toLowerCase().includes('promo')
                                  ? 'bg-rose-600 text-white'
                                  : product.badge.toLowerCase().includes('terlaris')
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-sky-700 text-white'
                            }`}
                          >
                            {product.badge}
                          </span>
                        )}
                        {discountPct > 0 && (
                          <span className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold shadow-sm">
                            Hemat {discountPct}%
                          </span>
                        )}
                      </div>
                      <span
                        className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-lg text-[10px] font-semibold tabular-nums backdrop-blur-sm ${
                          outOfStock
                            ? 'bg-rose-600/90 text-white'
                            : lowStock
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-900/75 text-white'
                        }`}
                      >
                        {outOfStock
                          ? 'Habis'
                          : lowStock
                            ? `Sisa ${product.stock}!`
                            : `Stok ${product.stock}`}
                      </span>
                    </div>

                    <div className="p-3 flex flex-col flex-1 gap-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase truncate">
                          {product.category || 'Umum'}
                        </span>
                        {hasVariants && (
                          <span className="text-[10px] font-semibold text-sky-700 shrink-0">
                            {product.variants!.length} varian
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-bold text-slate-900 leading-snug line-clamp-2 min-h-[2.1rem]">
                        {product.name}
                      </h3>

                      {isPreloved && (
                        <div
                          className="p-2 rounded-xl bg-amber-50 border border-amber-100 text-[10px] text-amber-900 leading-snug space-y-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <p className="line-clamp-2">{prelovedText}</p>
                          {csPhone && (
                            <a
                              href={buildWaLink(
                                csPhone,
                                `Halo CS ${settings.store_name}, saya ingin tanya kondisi barang preloved: ${product.name}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800"
                            >
                              <MessageCircle className="w-3 h-3" />
                              Chat CS WA
                            </a>
                          )}
                        </div>
                      )}

                      <div className="mt-auto pt-2 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          {discountPct > 0 && (
                            <span className="block text-[10px] text-slate-400 line-through tabular-nums leading-none mb-0.5">
                              {formatRp(product.original_price || 0)}
                            </span>
                          )}
                          <span className="block text-xs sm:text-sm font-extrabold text-sky-800 tabular-nums truncate">
                            {formatRp(product.price)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (hasVariants) {
                              setDetailProduct(product);
                            } else {
                              addToCart(product);
                            }
                          }}
                          disabled={outOfStock}
                          className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition-colors disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
                          aria-label={
                            hasVariants
                              ? `Pilih varian ${product.name}`
                              : `Tambah ${product.name} ke keranjang`
                          }
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right / Bottom: Online Cart Sidebar */}
        <aside className="bg-white rounded-3xl shadow-sm p-4 lg:sticky lg:top-20 space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-sky-700" />
              Keranjang Belanja
            </h2>
            <span className="text-xs font-semibold text-sky-700 tabular-nums">
              {cartCount} barang
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center space-y-2.5">
              <div className="w-16 h-16 rounded-3xl bg-slate-100 text-slate-300 flex items-center justify-center mx-auto">
                <ShoppingBag className="w-8 h-8 stroke-[1.5]" />
              </div>
              <p className="text-xs font-semibold text-slate-700">Keranjang masih kosong</p>
              <p className="text-[11px] text-slate-400 max-w-[200px] mx-auto leading-relaxed">
                Tekan tombol &ldquo;+&rdquo; pada produk pilihan Anda untuk mulai memesan via WhatsApp.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {cart.map((item) => {
                  const key = item.cartKey || getCartItemKey(item.id, item.variant);
                  return (
                    <div key={key} className="flex gap-2.5 items-center">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        <AppImage src={item.image} alt={item.name} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                        {item.variant && (
                          <p className="text-[10px] text-slate-500 truncate">{item.variant}</p>
                        )}
                        <p className="text-[11px] font-bold text-sky-700 tabular-nums">
                          {formatRp(item.price)}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCartQty(key, item.qty - 1)}
                            className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                            aria-label="Kurangi jumlah"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-semibold tabular-nums w-6 text-center">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(key, item.qty + 1)}
                            className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                            aria-label="Tambah jumlah"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(key)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        aria-label="Hapus item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Total Belanja</span>
                  <span className="text-base font-extrabold text-slate-900 tabular-nums">
                    {formatRp(cartSubtotal)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCheckoutModal(true)}
                  className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
                >
                  Lanjut Form Pemesanan &amp; Bukti Bayar
                </button>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Floating CS WhatsApp button */}
      {csPhone && (
        <a
          href={buildWaLink(csPhone, `Halo CS ${settings.store_name}, saya ingin bertanya tentang produk di katalog.`)}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-lg shadow-emerald-900/25 transition-transform hover:scale-105"
        >
          <MessageCircle className="w-4 h-4" />
          <span>💬 Tanya CS</span>
        </a>
      )}

      {showShareModal && <ShareCatalogModal onClose={() => setShowShareModal(false)} />}
      {showCheckoutModal && <CheckoutModal onClose={() => setShowCheckoutModal(false)} />}
      {showTrackingModal && <OrderTrackingModal onClose={() => setShowTrackingModal(false)} />}
      {detailProduct && (
        <ProductDetailModal
          product={detailProduct}
          onClose={() => setDetailProduct(null)}
        />
      )}
    </div>
  );
};
