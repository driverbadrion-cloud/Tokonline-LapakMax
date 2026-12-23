import React, { useMemo, useState } from 'react';
import { Search, Plus, Minus, Trash2, ShoppingCart } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatRp } from '../lib/utils';
import { CartItem, Order, PaymentMethod, Product } from '../types';
import { AppImage } from './AppImage';
import { ReceiptModal } from './ReceiptModal';

export const PosView: React.FC = () => {
  const { products, settings, createPosOrder, showToast } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [posCart, setPosCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD/Cash');
  const [customerName, setCustomerName] = useState('');
  const [processing, setProcessing] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Omit<Order, 'id'> | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(['Semua', ...settings.categories]);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [settings.categories, products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'Semua' && p.category !== selectedCategory) return false;
      if (q && !`${p.name} ${p.category} ${p.badge}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, searchQuery, selectedCategory]);

  const addPosItem = (product: Product) => {
    if (product.stock <= 0) {
      showToast('Stok produk habis', 'error');
      return;
    }
    setPosCart((prev) => {
      const found = prev.find((i) => i.id === product.id);
      if (found) {
        if (found.qty >= product.stock) {
          showToast(`Stok tersisa ${product.stock}`, 'info');
          return prev;
        }
        return prev.map((i) => (i.id === product.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          id: product.id,
          name: product.name,
          price: product.price,
          qty: 1,
          image: product.image,
          stock: product.stock,
        },
      ];
    });
  };

  const updatePosQty = (id: string, qty: number) => {
    setPosCart((prev) => {
      if (qty <= 0) return prev.filter((i) => i.id !== id);
      return prev.map((i) => (i.id === id ? { ...i, qty: Math.min(qty, i.stock) } : i));
    });
  };

  const subtotal = posCart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const tax = Math.round(subtotal * 0.1);
  const grandTotal = subtotal + tax;

  const handleCheckout = async () => {
    if (posCart.length === 0) {
      showToast('Tambahkan produk ke keranjang kasir terlebih dahulu', 'error');
      return;
    }
    setProcessing(true);
    try {
      const order = await createPosOrder(posCart, paymentMethod, customerName || 'Pelanggan Kasir');
      setReceiptOrder(order);
      setPosCart([]);
      setCustomerName('');
      showToast('Transaksi kasir berhasil dicatat!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses transaksi kasir.';
      showToast(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
      {/* Left: Search + Product Grid */}
      <div className="space-y-4 min-w-0">
        <div className="bg-white rounded-3xl p-4 shadow-sm space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk di kasir..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat
                    ? 'bg-sky-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {filteredProducts.map((product) => {
            const outOfStock = product.stock <= 0;
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => addPosItem(product)}
                disabled={outOfStock}
                className="text-left bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="relative aspect-square bg-slate-100 w-full">
                  <AppImage src={product.image} alt={product.name} />
                  <span
                    className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-lg text-[10px] font-semibold tabular-nums ${
                      outOfStock ? 'bg-rose-600 text-white' : 'bg-slate-900/75 text-white'
                    }`}
                  >
                    Stok {product.stock}
                  </span>
                </div>
                <div className="p-2.5 flex-1 flex flex-col">
                  <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                    {product.name}
                  </p>
                  <p className="mt-auto pt-1.5 text-xs font-extrabold text-sky-800 tabular-nums">
                    {formatRp(product.price)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: POS Cart */}
      <aside className="bg-white rounded-3xl shadow-sm p-4 lg:sticky lg:top-20 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-emerald-600" />
            Keranjang Kasir
          </h2>
          {posCart.length > 0 && (
            <button
              type="button"
              onClick={() => setPosCart([])}
              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
            >
              Kosongkan
            </button>
          )}
        </div>

        <input
          type="text"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Nama pelanggan (opsional)"
          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
        />

        {posCart.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            Ketuk produk di sebelah kiri untuk menambahkan ke transaksi.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {posCart.map((item) => (
              <div key={item.id} className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                  <p className="text-[11px] text-sky-700 font-bold tabular-nums">
                    {formatRp(item.price * item.qty)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updatePosQty(item.id, item.qty - 1)}
                    className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-xs font-bold tabular-nums w-5 text-center">{item.qty}</span>
                  <button
                    type="button"
                    onClick={() => updatePosQty(item.id, item.qty + 1)}
                    disabled={item.qty >= item.stock}
                    className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosCart((prev) => prev.filter((i) => i.id !== item.id))}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    aria-label="Hapus"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-600">Metode Bayar</label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'COD/Cash', label: '💵 Cash' },
                { id: 'QRIS', label: '📲 QRIS' },
                { id: 'Transfer Bank', label: '🏦 Bank' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaymentMethod(opt.id)}
                className={`py-2 rounded-xl text-[11px] font-semibold border transition-colors ${
                  paymentMethod === opt.id
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-500">
            <span>Subtotal</span>
            <span className="tabular-nums font-medium">{formatRp(subtotal)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>PPN 10%</span>
            <span className="tabular-nums font-medium">{formatRp(tax)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-extrabold text-slate-900">
            <span>Grand Total</span>
            <span className="tabular-nums text-sky-800">{formatRp(grandTotal)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckout}
          disabled={posCart.length === 0 || processing}
          className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
        >
          {processing ? 'Memproses...' : '💳 Bayar & Cetak Struk'}
        </button>
      </aside>

      {receiptOrder && (
        <ReceiptModal
          order={receiptOrder}
          settings={settings}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  );
};
