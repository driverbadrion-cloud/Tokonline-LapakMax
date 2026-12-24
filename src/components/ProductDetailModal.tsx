import React, { useState } from 'react';
import {
  X,
  Minus,
  Plus,
  ShoppingBag,
  MessageCircle,
  AlertTriangle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DEFAULT_PRELOVED_NOTE } from '../lib/defaultData';
import {
  buildWaLink,
  calcDiscountPercent,
  calcSavingsAmount,
  formatRp,
  isPrelovedProduct,
} from '../lib/utils';
import { Product } from '../types';
import { AppImage } from './AppImage';

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
}) => {
  const { settings, addToCart } = useStore();
  const variants = product.variants && product.variants.length > 0 ? product.variants : [];
  const [selectedVariant, setSelectedVariant] = useState<string>(variants[0] || '');
  const [qty, setQty] = useState(1);

  const outOfStock = product.stock <= 0;
  const lowStock = product.stock > 0 && product.stock <= 3;
  const isPreloved = isPrelovedProduct(product);
  const discountPct = calcDiscountPercent(product.price, product.original_price);
  const savings = calcSavingsAmount(product.price, product.original_price);
  const prelovedText = settings.preloved_note?.trim() || DEFAULT_PRELOVED_NOTE;
  const csPhone = settings.cs_whatsapp || settings.whatsapp;

  const handleAdd = () => {
    if (outOfStock) return;
    addToCart(product, variants.length > 0 ? selectedVariant : undefined, qty);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[4/3] sm:aspect-[16/10] bg-slate-100 shrink-0 overflow-hidden">
          <AppImage
            src={product.image}
            alt={product.name}
            fallbackLabel={product.name}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/60 hover:bg-slate-950/80 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
            aria-label="Tutup detail produk"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            {product.badge && (
              <span
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold shadow-sm ${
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
              <span className="px-2.5 py-1 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold shadow-sm">
                Hemat {discountPct}%
              </span>
            )}
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {product.category || 'Umum'}
            </span>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
              {product.name}
            </h2>

            <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
              <span className="text-xl font-extrabold text-sky-800 tabular-nums">
                {formatRp(product.price)}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="text-xs text-slate-400 line-through tabular-nums">
                    {formatRp(product.original_price || 0)}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 text-[10px] font-bold tabular-nums">
                    Hemat {formatRp(savings)}
                  </span>
                </>
              )}
            </div>

            <div className="pt-1 flex items-center gap-2 text-xs">
              {outOfStock ? (
                <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-rose-700 font-semibold">
                  Stok Habis
                </span>
              ) : lowStock ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-800 font-semibold tabular-nums">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  Stok Menipis — tersisa {product.stock}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 font-semibold tabular-nums">
                  Tersedia {product.stock} pcs
                </span>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1">
            <h3 className="text-xs font-bold text-slate-700">Deskripsi Produk</h3>
            <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
              {product.description?.trim() ||
                'Produk siap dipesan. Hubungi CS WhatsApp jika Anda membutuhkan detail ukuran, bahan, atau foto tambahan.'}
            </p>
          </div>

          {/* Variant Selector */}
          {variants.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">Pilih Varian</h3>
                <span className="text-[11px] font-semibold text-sky-700">
                  {selectedVariant}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const active = selectedVariant === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Preloved Notice */}
          {isPreloved && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-100 text-[11px] text-amber-900 space-y-1.5 leading-relaxed">
              <p>{prelovedText}</p>
              {csPhone && (
                <a
                  href={buildWaLink(
                    csPhone,
                    `Halo CS ${settings.store_name}, saya ingin tanya kondisi detail barang preloved: ${product.name}${selectedVariant ? ` (${selectedVariant})` : ''}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:text-emerald-800"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Tanya Foto Asli via WA CS
                </a>
              )}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-5 py-4 border-t border-slate-100 bg-white flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-100 rounded-2xl p-1">
            <button
              type="button"
              disabled={outOfStock || qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="w-8 h-8 rounded-xl bg-white text-slate-700 flex items-center justify-center shadow-xs disabled:opacity-40"
              aria-label="Kurangi"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-7 text-center text-xs font-extrabold tabular-nums">
              {qty}
            </span>
            <button
              type="button"
              disabled={outOfStock || qty >= product.stock}
              onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
              className="w-8 h-8 rounded-xl bg-white text-slate-700 flex items-center justify-center shadow-xs disabled:opacity-40"
              aria-label="Tambah"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={handleAdd}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:bg-slate-200 disabled:text-slate-400"
          >
            <ShoppingBag className="w-4 h-4" />
            {outOfStock
              ? 'Stok Habis'
              : `Tambah · ${formatRp(product.price * qty)}`}
          </button>
        </div>
      </div>
    </div>
  );
};
