import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Search,
  X,
  Truck,
  CheckCircle2,
  Clock,
  Save,
  Printer,
  MessageCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildPosReceiptWaUrl, formatRp, hasValidCustomerWa } from '../lib/utils';
import { Order, OrderStatus } from '../types';
import { ReceiptModal } from './ReceiptModal';

type FilterChip = 'Semua' | OrderStatus;

const STATUS_BADGE: Record<OrderStatus, string> = {
  'Menunggu Pembayaran': 'bg-amber-100 text-amber-800',
  'Sudah Dibayar (Verifikasi)': 'bg-emerald-100 text-emerald-800',
  Diproses: 'bg-sky-100 text-sky-800',
  Dikirim: 'bg-violet-100 text-violet-800',
  Selesai: 'bg-green-100 text-green-800',
};

const FILTER_LABELS: Array<{ id: FilterChip; label: string }> = [
  { id: 'Semua', label: 'Semua' },
  { id: 'Menunggu Pembayaran', label: 'Menunggu Bayar' },
  { id: 'Sudah Dibayar (Verifikasi)', label: 'Sudah Dibayar' },
  { id: 'Diproses', label: 'Diproses' },
  { id: 'Dikirim', label: 'Dikirim' },
  { id: 'Selesai', label: 'Selesai' },
];

export const OrdersAdminView: React.FC = () => {
  const { settings, orders, ordersLoaded, updateOrderStatus, updateOrderShipping, showToast } = useStore();
  const [activeFilter, setActiveFilter] = useState<FilterChip>('Semua');
  const [proofModalUrl, setProofModalUrl] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [shippingDrafts, setShippingDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = { Semua: orders.length };
    orders.forEach((o) => {
      map[o.status] = (map[o.status] || 0) + 1;
    });
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (activeFilter === 'Semua') return orders;
    return orders.filter((o) => o.status === activeFilter);
  }, [orders, activeFilter]);

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    setBusyId(order.id);
    try {
      await updateOrderStatus(order.id, nextStatus);
      showToast(`${order.order_id} → ${nextStatus}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengubah status pesanan.';
      showToast(msg, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveShipping = async (order: Order) => {
    const raw = shippingDrafts[order.id];
    const nextFee = Math.max(0, Math.round(Number(raw ?? order.shipping_fee) || 0));
    const subtotal = order.items.reduce((s, i) => s + i.price * i.qty, 0);
    const newTotal = subtotal + (order.tax_amount || 0) + nextFee;
    setBusyId(order.id);
    try {
      await updateOrderShipping(order.id, nextFee, newTotal);
      showToast(`Ongkir ${order.order_id} diperbarui menjadi ${formatRp(nextFee)}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui ongkir.';
      showToast(msg, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Status Chips */}
      <div className="bg-white rounded-3xl p-3.5 shadow-sm flex gap-2 overflow-x-auto no-scrollbar">
        {FILTER_LABELS.map((chip) => {
          const active = activeFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveFilter(chip.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-sky-700 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>{chip.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {counts[chip.id] || 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Empty States */}
      {!ordersLoaded ? (
        <div className="bg-white rounded-3xl p-10 text-center text-xs text-slate-400">
          Memuat daftar pesanan...
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center shadow-sm space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <ClipboardList className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">Belum Ada Pesanan</h3>
          <p className="text-xs text-slate-500">
            Pesanan dari Toko Online dan Kasir (POS) akan tampil otomatis di sini.
          </p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center shadow-sm space-y-2">
          <Clock className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">
            Tidak ada pesanan dengan status &ldquo;{activeFilter}&rdquo;
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const canEditShipping =
              order.delivery_method !== 'Ambil Sendiri' && order.delivery_method !== 'Kasir (POS)';
            const draftValue = shippingDrafts[order.id] ?? String(order.shipping_fee);
            const isBusy = busyId === order.id;

            return (
              <article
                key={order.id}
                className="bg-white rounded-3xl shadow-sm p-4 sm:p-5 flex flex-col gap-3.5"
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-extrabold font-mono text-sky-800">{order.order_id}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{order.order_date}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-xl text-[10px] font-bold whitespace-nowrap ${STATUS_BADGE[order.status]}`}
                  >
                    {order.status}
                  </span>
                </div>

                <div className="text-xs space-y-1 text-slate-700">
                  <p className="font-bold text-slate-900">
                    {order.customer_name} ·{' '}
                    <span className="font-mono font-medium text-slate-600">
                      {order.customer_phone}
                    </span>
                  </p>
                  <p className="text-slate-500">{order.address || '-'}</p>
                  <p className="text-[11px] text-slate-500">
                    <strong className="text-slate-700">{order.delivery_method}</strong> ·{' '}
                    <strong className="text-slate-700">{order.payment_method}</strong>
                  </p>
                  {order.notes && (
                    <p className="text-[11px] italic text-slate-500">Catatan: {order.notes}</p>
                  )}
                </div>

                {/* Proof of payment */}
                <div>
                  {order.proof_of_payment ? (
                    <button
                      type="button"
                      onClick={() => setProofModalUrl(order.proof_of_payment)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold transition-colors"
                    >
                      <Search className="w-3.5 h-3.5" />
                      🔍 Lihat Bukti Transfer
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Belum ada bukti transfer</span>
                  )}
                </div>

                {/* Items */}
                <div className="bg-slate-50 rounded-2xl p-3 space-y-1.5 text-xs">
                  {order.items.map((item, idx) => (
                    <div key={`${item.id}-${idx}`} className="flex justify-between gap-2">
                      <span className="text-slate-700 truncate">
                        {item.qty}× {item.name}
                        {item.variant ? (
                          <span className="text-slate-400"> ({item.variant})</span>
                        ) : null}
                      </span>
                      <span className="tabular-nums font-semibold text-slate-900 shrink-0">
                        {formatRp(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                  {order.tax_amount > 0 && (
                    <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                      <span>PPN 10%</span>
                      <span className="tabular-nums">{formatRp(order.tax_amount)}</span>
                    </div>
                  )}
                  {order.payment_method === 'COD/Cash' && (order.cash_received || 0) > 0 && (
                    <div className="flex justify-between text-[11px] text-emerald-700 pt-1 border-t border-slate-200">
                      <span>Tunai: {formatRp(order.cash_received || 0)}</span>
                      <span className="tabular-nums font-semibold">
                        Kembali: {formatRp(order.change_amount || 0)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Manual Shipping Editor */}
                {canEditShipping && (
                  <div className="flex items-center gap-2 text-xs">
                    <Truck className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-slate-500 shrink-0">Ongkir:</span>
                    <input
                      type="number"
                      min={0}
                      value={draftValue}
                      onChange={(e) =>
                        setShippingDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                      className="w-28 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-sky-700"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveShipping(order)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold disabled:opacity-50"
                    >
                      <Save className="w-3 h-3" />
                      Simpan
                    </button>
                  </div>
                )}

                <div className="pt-2.5 border-t border-slate-100 mt-auto flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Total Transaksi</span>
                    <span className="text-sm font-extrabold text-sky-800 tabular-nums">
                      {formatRp(order.total_amount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {hasValidCustomerWa(order.customer_phone) && (
                      <a
                        href={buildPosReceiptWaUrl(order, settings)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Kirim struk digital ke WA ${order.customer_phone}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3 h-3" />
                        WA
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setReceiptOrder(order)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold"
                    >
                      <Printer className="w-3 h-3" />
                      Struk
                    </button>
                    {order.status !== 'Diproses' && order.status !== 'Selesai' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(order, 'Diproses')}
                        className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        Proses
                      </button>
                    )}
                    {order.status !== 'Dikirim' && order.status !== 'Selesai' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(order, 'Dikirim')}
                        className="px-3 py-1.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        Kirim
                      </button>
                    )}
                    {order.status !== 'Selesai' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(order, 'Selesai')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Selesai
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Proof Modal */}
      {proofModalUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setProofModalUrl(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Bukti Transfer</h3>
              <button
                type="button"
                onClick={() => setProofModalUrl(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50">
              <img
                src={proofModalUrl}
                alt="Bukti Transfer Pembeli"
                className="w-full max-h-[70vh] object-contain rounded-2xl"
              />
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
