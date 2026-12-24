import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  History,
  Printer,
  MessageCircle,
  Calculator,
  Delete,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  buildPosReceiptWaUrl,
  calcDiscountPercent,
  formatLocalDate,
  formatRp,
  generateOrderId,
  getCartItemKey,
  hasValidCustomerWa,
  normalizeWaPhone,
} from '../lib/utils';
import { CartItem, Order, PaymentMethod, Product } from '../types';
import { AppImage } from './AppImage';
import { ReceiptModal } from './ReceiptModal';

const QUICK_CASH_NOMINALS = [10000, 20000, 50000, 100000, 200000];
const ADD_CASH_NOMINALS = [5000, 10000, 20000, 50000];

function formatNominalShort(value: number): string {
  return value >= 1000 ? `${value / 1000}rb` : String(value);
}

function getSuggestedCashAmounts(total: number): number[] {
  if (total <= 0) return QUICK_CASH_NOMINALS;
  const candidates = new Set<number>();
  const ceilTo = (step: number) => Math.ceil(total / step) * step;
  [10000, 20000, 50000, 100000].forEach((step) => {
    const rounded = ceilTo(step);
    if (rounded > total) candidates.add(rounded);
  });
  QUICK_CASH_NOMINALS.forEach((nom) => {
    if (nom > total) candidates.add(nom);
  });
  return Array.from(candidates).sort((a, b) => a - b).slice(0, 4);
}

export const PosView: React.FC = () => {
  const { products, orders, settings, createPosOrder, showToast } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [posCart, setPosCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD/Cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [processing, setProcessing] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Omit<Order, 'id'> | null>(null);
  const [showRecentPos, setShowRecentPos] = useState(false);
  const [variantPickerProduct, setVariantPickerProduct] = useState<Product | null>(null);
  const [draftOrderId, setDraftOrderId] = useState<string>(() => generateOrderId());
  const [showCashKeypad, setShowCashKeypad] = useState(false);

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

  const recentPosOrders = useMemo(
    () => orders.filter((o) => o.source === 'pos').slice(0, 6),
    [orders]
  );

  const pushToPosCart = (product: Product, variant?: string) => {
    if (product.stock <= 0) {
      showToast('Stok produk habis', 'error');
      return;
    }
    const cleanVariant = variant?.trim() || undefined;
    const cartKey = getCartItemKey(product.id, cleanVariant);

    setPosCart((prev) => {
      const totalForProduct = prev
        .filter((i) => i.id === product.id)
        .reduce((sum, i) => sum + i.qty, 0);
      if (totalForProduct >= product.stock) {
        showToast(`Stok tersisa ${product.stock}`, 'info');
        return prev;
      }
      const found = prev.find((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) === cartKey);
      if (found) {
        return prev.map((i) =>
          (i.cartKey || getCartItemKey(i.id, i.variant)) === cartKey
            ? { ...i, qty: i.qty + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          id: product.id,
          cartKey,
          variant: cleanVariant,
          name: product.name,
          price: product.price,
          qty: 1,
          image: product.image,
          stock: product.stock,
        },
      ];
    });
    setVariantPickerProduct(null);
  };

  const handleProductTap = (product: Product) => {
    if (product.stock <= 0) {
      showToast('Stok produk habis', 'error');
      return;
    }
    if (product.variants && product.variants.length > 0) {
      setVariantPickerProduct(product);
      return;
    }
    pushToPosCart(product);
  };

  const updatePosQty = (cartKey: string, qty: number) => {
    setPosCart((prev) => {
      if (qty <= 0) {
        return prev.filter((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) !== cartKey);
      }
      const target = prev.find((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) === cartKey);
      if (!target) return prev;
      const otherQty = prev
        .filter((i) => i.id === target.id && (i.cartKey || getCartItemKey(i.id, i.variant)) !== cartKey)
        .reduce((sum, i) => sum + i.qty, 0);
      const maxAllowed = Math.max(1, target.stock - otherQty);
      return prev.map((i) =>
        (i.cartKey || getCartItemKey(i.id, i.variant)) === cartKey
          ? { ...i, qty: Math.min(qty, maxAllowed) }
          : i
      );
    });
  };

  const removePosItem = (cartKey: string) => {
    setPosCart((prev) =>
      prev.filter((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) !== cartKey)
    );
  };

  const subtotal = posCart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const tax = Math.round(subtotal * 0.1);
  const grandTotal = subtotal + tax;

  const cashReceivedNum = cashReceivedInput.trim() === '' ? 0 : Math.max(0, Number(cashReceivedInput) || 0);
  const hasCashInput = paymentMethod === 'COD/Cash' && cashReceivedInput.trim() !== '';
  const cashDiff = cashReceivedNum - grandTotal;
  const cashInsufficient = hasCashInput && grandTotal > 0 && cashReceivedNum < grandTotal;
  const cashExact = hasCashInput && grandTotal > 0 && cashDiff === 0;
  const suggestedCashAmounts = useMemo(
    () => getSuggestedCashAmounts(grandTotal),
    [grandTotal]
  );

  const handleCashTextChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^0-9]/g, '');
    setCashReceivedInput(digitsOnly ? String(Math.min(Number(digitsOnly), 999999999)) : '');
  };

  const handleAddCashNominal = (amount: number) => {
    const next = Math.min(cashReceivedNum + amount, 999999999);
    setCashReceivedInput(String(next));
  };

  const handleKeypadPress = (key: string) => {
    if (key === 'C') {
      setCashReceivedInput('');
      return;
    }
    if (key === 'BACK') {
      setCashReceivedInput((prev) => prev.slice(0, -1));
      return;
    }
    const nextRaw = `${cashReceivedInput}${key}`.replace(/^0+(?=\d)/, '');
    if (nextRaw.length <= 9) {
      setCashReceivedInput(nextRaw);
    }
  };

  const normalizedBuyerWa = normalizeWaPhone(customerPhone);
  const hasValidBuyerWa = hasValidCustomerWa(customerPhone);

  const previewWaHref = useMemo(() => {
    if (posCart.length === 0 || !hasValidBuyerWa) return '';
    const previewOrder: Omit<Order, 'id'> = {
      order_id: draftOrderId,
      customer_name: customerName.trim() || 'Pelanggan Kasir',
      customer_phone: normalizedBuyerWa,
      address: 'Transaksi Langsung di Toko',
      delivery_method: 'Kasir (POS)',
      payment_method: paymentMethod,
      notes: 'Transaksi Kasir (POS)',
      items: posCart.map((i) => ({
        id: i.id,
        name: i.name,
        price: i.price,
        qty: i.qty,
        image: '',
        ...(i.variant ? { variant: i.variant } : {}),
      })),
      shipping_fee: 0,
      tax_amount: tax,
      total_amount: grandTotal,
      ...(hasCashInput && cashReceivedNum > 0
        ? { cash_received: cashReceivedNum, change_amount: Math.max(0, cashDiff) }
        : {}),
      status: 'Selesai',
      proof_of_payment: '',
      order_date: formatLocalDate(),
      source: 'pos',
    };
    return buildPosReceiptWaUrl(previewOrder, settings, normalizedBuyerWa);
  }, [
    posCart,
    hasValidBuyerWa,
    draftOrderId,
    customerName,
    normalizedBuyerWa,
    paymentMethod,
    tax,
    grandTotal,
    hasCashInput,
    cashReceivedNum,
    cashDiff,
    settings,
  ]);

  const handleCheckout = async (sentToWa = false) => {
    if (posCart.length === 0) {
      showToast('Tambahkan produk ke keranjang kasir terlebih dahulu', 'error');
      return;
    }
    if (cashInsufficient) {
      showToast('Nominal uang diterima kurang dari Grand Total.', 'error');
      return;
    }
    setProcessing(true);
    try {
      const order = await createPosOrder(posCart, paymentMethod, {
        orderId: draftOrderId,
        customerName: customerName || 'Pelanggan Kasir',
        customerPhone,
        cashReceived: hasCashInput ? cashReceivedNum : undefined,
        changeAmount: hasCashInput ? Math.max(0, cashDiff) : undefined,
      });
      setReceiptOrder(order);
      setPosCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setCashReceivedInput('');
      setDraftOrderId(generateOrderId());
      showToast(
        sentToWa
          ? 'Transaksi disimpan & WhatsApp struk dibuka!'
          : 'Transaksi kasir berhasil dicatat!',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses transaksi kasir.';
      showToast(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-5 items-start">
      {/* Left: Search + Product Grid + Recent POS Orders */}
      <div className="space-y-4 min-w-0">
        <div className="bg-white rounded-3xl p-4 shadow-sm space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari produk di kasir..."
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowRecentPos((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold border transition-colors shrink-0 ${
                showRecentPos
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Riwayat POS</span>
              {recentPosOrders.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                    showRecentPos ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {recentPosOrders.length}
                </span>
              )}
            </button>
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

        {/* Collapsible Recent POS History for instant receipt reprint */}
        {showRecentPos && (
          <div className="bg-white rounded-3xl p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900">
                Riwayat Transaksi POS Terbaru (Cetak Ulang Struk)
              </h3>
              <button
                type="button"
                onClick={() => setShowRecentPos(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentPosOrders.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                Belum ada transaksi kasir POS tercatat.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {recentPosOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-2 bg-slate-50 rounded-2xl p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold text-sky-800 truncate">
                        {order.order_id}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {order.customer_name} · {order.payment_method}
                      </p>
                      <p className="text-[11px] font-bold text-slate-900 tabular-nums">
                        {formatRp(order.total_amount)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={buildPosReceiptWaUrl(order, settings)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={
                          hasValidCustomerWa(order.customer_phone)
                            ? `Kirim struk ke WA ${order.customer_phone}`
                            : 'Bagikan struk via WhatsApp'
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3 h-3" />
                        WA
                      </a>
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(order)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold"
                      >
                        <Printer className="w-3 h-3" />
                        Struk
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {filteredProducts.map((product) => {
            const outOfStock = product.stock <= 0;
            const lowStock = product.stock > 0 && product.stock <= 3;
            const discountPct = calcDiscountPercent(product.price, product.original_price);
            const hasVariants = Boolean(product.variants && product.variants.length > 0);
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => handleProductTap(product)}
                disabled={outOfStock}
                className="text-left bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="relative aspect-square bg-slate-100 w-full">
                  <AppImage src={product.image} alt={product.name} />
                  {discountPct > 0 && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-lg text-[10px] font-extrabold bg-rose-600 text-white">
                      -{discountPct}%
                    </span>
                  )}
                  <span
                    className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-lg text-[10px] font-semibold tabular-nums ${
                      outOfStock
                        ? 'bg-rose-600 text-white'
                        : lowStock
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-900/75 text-white'
                    }`}
                  >
                    Stok {product.stock}
                  </span>
                </div>
                <div className="p-2.5 flex-1 flex flex-col">
                  <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                    {product.name}
                  </p>
                  {hasVariants && (
                    <p className="text-[10px] text-sky-700 font-semibold mt-0.5">
                      {product.variants!.length} varian
                    </p>
                  )}
                  <div className="mt-auto pt-1.5">
                    {discountPct > 0 && (
                      <p className="text-[10px] text-slate-400 line-through tabular-nums">
                        {formatRp(product.original_price || 0)}
                      </p>
                    )}
                    <p className="text-xs font-extrabold text-sky-800 tabular-nums">
                      {formatRp(product.price)}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: POS Cart & Cash Calculator */}
      <aside className="bg-white rounded-3xl shadow-sm p-4 lg:sticky lg:top-20 space-y-3.5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-emerald-600" />
            Keranjang Kasir
          </h2>
          {posCart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPosCart([]);
                setCashReceivedInput('');
              }}
              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
            >
              Kosongkan
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Nama pelanggan (opsional)"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
          />
          <div>
            <input
              type="tel"
              inputMode="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="No. WA pembeli untuk kirim struk (mis. 0812...)"
              className={`w-full px-3 py-2 rounded-xl bg-slate-50 border text-xs focus:outline-none transition-colors ${
                customerPhone.trim()
                  ? hasValidBuyerWa
                    ? 'border-emerald-500 focus:border-emerald-600 bg-emerald-50/40'
                    : 'border-amber-400 focus:border-amber-500'
                  : 'border-slate-200 focus:border-emerald-600'
              }`}
            />
            {customerPhone.trim() && (
              <p
                className={`text-[10px] font-medium mt-1 px-1 ${
                  hasValidBuyerWa ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {hasValidBuyerWa
                  ? `✓ Siap kirim struk langsung ke +${normalizedBuyerWa}`
                  : 'Masukkan minimal 8 digit nomor WhatsApp pembeli'}
              </p>
            )}
          </div>
        </div>

        {posCart.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">
            Ketuk produk di sebelah kiri untuk menambahkan ke transaksi.
          </p>
        ) : (
          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {posCart.map((item) => {
              const key = item.cartKey || getCartItemKey(item.id, item.variant);
              return (
                <div key={key} className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                    {item.variant && (
                      <p className="text-[10px] text-slate-500 truncate">{item.variant}</p>
                    )}
                    <p className="text-[11px] text-sky-700 font-bold tabular-nums">
                      {formatRp(item.price * item.qty)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updatePosQty(key, item.qty - 1)}
                      className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold tabular-nums w-5 text-center">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updatePosQty(key, item.qty + 1)}
                      className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePosItem(key)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      aria-label="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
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

        {/* Cash Received & Change Calculator */}
        {paymentMethod === 'COD/Cash' && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5 text-sky-700" />
                Kalkulator Uang & Kembalian
              </label>
              <button
                type="button"
                onClick={() => setShowCashKeypad((v) => !v)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-colors ${
                  showCashKeypad
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {showCashKeypad ? 'Tutup Keypad' : 'Keypad'}
              </button>
            </div>

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={cashReceivedNum > 0 || cashReceivedInput === '0' ? cashReceivedNum.toLocaleString('id-ID') : ''}
                onChange={(e) => handleCashTextChange(e.target.value)}
                placeholder="Masukkan uang diterima..."
                className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-extrabold text-slate-900 tabular-nums focus:outline-none focus:border-sky-700"
              />
              {cashReceivedInput !== '' && (
                <button
                  type="button"
                  onClick={() => setCashReceivedInput('')}
                  aria-label="Hapus nominal"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Smart Quick Nominal Suggestions */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={grandTotal <= 0}
                  onClick={() => setCashReceivedInput(String(grandTotal))}
                  className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[10px] font-bold disabled:opacity-40 transition-colors"
                >
                  Uang Pas
                </button>
                {suggestedCashAmounts.map((nom) => (
                  <button
                    key={nom}
                    type="button"
                    onClick={() => setCashReceivedInput(String(nom))}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold tabular-nums transition-colors ${
                      cashReceivedNum === nom && hasCashInput
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    {formatNominalShort(nom)}
                  </button>
                ))}
              </div>

              {/* Additive Banknote Tap Buttons */}
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[10px] text-slate-400 font-medium mr-0.5">Tambah:</span>
                {ADD_CASH_NOMINALS.map((nom) => (
                  <button
                    key={`add-${nom}`}
                    type="button"
                    onClick={() => handleAddCashNominal(nom)}
                    className="px-1.5 py-0.5 rounded-md bg-slate-200/70 hover:bg-slate-300/70 text-slate-700 text-[10px] font-semibold tabular-nums"
                  >
                    +{formatNominalShort(nom)}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional On-Screen Numeric Keypad */}
            {showCashKeypad && (
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {['7', '8', '9', '4', '5', '6', '1', '2', '3', '000', '0'].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeypadPress(key)}
                    className="py-2 rounded-xl bg-white border border-slate-200 hover:bg-sky-50 hover:border-sky-300 text-xs font-extrabold text-slate-800 tabular-nums transition-colors"
                  >
                    {key}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleKeypadPress('BACK')}
                  aria-label="Hapus satu digit"
                  className="py-2 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 flex items-center justify-center transition-colors"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* High-Contrast Change / Shortfall Readout */}
            {hasCashInput && grandTotal > 0 ? (
              <div
                className={`rounded-xl px-3 py-2.5 flex items-center justify-between border ${
                  cashInsufficient
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : cashExact
                      ? 'bg-sky-50 border-sky-200 text-sky-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wide opacity-80">
                    {cashInsufficient ? 'Uang Kurang' : cashExact ? 'Status Bayar' : 'Kembalian'}
                  </span>
                  <span className="block text-[10px] opacity-70 tabular-nums">
                    Diterima {formatRp(cashReceivedNum)}
                  </span>
                </div>
                <span className="text-base font-extrabold tabular-nums">
                  {cashExact ? 'Uang Pas ✓' : formatRp(Math.abs(cashDiff))}
                </span>
              </div>
            ) : grandTotal > 0 ? (
              <p className="text-[10px] text-slate-400">
                Ketuk nominal cepat atau ketik uang diterima untuk menghitung kembalian otomatis.
              </p>
            ) : null}
          </div>
        )}

        <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs">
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

        <div className="space-y-2">
          {posCart.length > 0 && hasValidBuyerWa && !cashInsufficient && !processing && (
            <a
              href={previewWaHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void handleCheckout(true);
              }}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              📲 Bayar & Kirim Struk WA
            </a>
          )}
          <button
            type="button"
            onClick={() => handleCheckout(false)}
            disabled={posCart.length === 0 || processing || cashInsufficient}
            className={`w-full py-3 rounded-2xl text-xs font-bold shadow-sm transition-colors disabled:opacity-50 ${
              posCart.length > 0 && hasValidBuyerWa && !cashInsufficient && !processing
                ? 'bg-sky-700 hover:bg-sky-800 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {processing ? 'Memproses...' : '💳 Bayar & Cetak Struk'}
          </button>
        </div>
      </aside>

      {/* Variant Picker Modal for POS */}
      {variantPickerProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setVariantPickerProduct(null)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-xs p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Pilih Varian
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  {variantPickerProduct.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerProduct(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {(variantPickerProduct.variants || []).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => pushToPosCart(variantPickerProduct, v)}
                  className="w-full py-2.5 px-3 rounded-2xl bg-slate-50 hover:bg-sky-700 hover:text-white border border-slate-200 text-xs font-semibold text-slate-800 transition-colors flex items-center justify-between"
                >
                  <span>{v}</span>
                  <span className="tabular-nums opacity-80">
                    {formatRp(variantPickerProduct.price)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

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
