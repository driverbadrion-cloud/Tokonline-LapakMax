import React, { useState } from 'react';
import {
  X,
  Search,
  PackageCheck,
  CheckCircle2,
  Clock,
  Truck,
  MessageCircle,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWaLink, formatRp } from '../lib/utils';
import { ORDER_STATUS_LIST, OrderTracking } from '../types';

interface OrderTrackingModalProps {
  onClose: () => void;
}

const STEP_LABELS: Record<string, string> = {
  'Menunggu Pembayaran': 'Menunggu Pembayaran',
  'Sudah Dibayar (Verifikasi)': 'Verifikasi Bayar',
  Diproses: 'Sedang Diproses',
  Dikirim: 'Sedang Dikirim',
  Selesai: 'Selesai',
};

export const OrderTrackingModal: React.FC<OrderTrackingModalProps> = ({ onClose }) => {
  const { settings, lookupOrderTracking } = useStore();
  const [orderIdInput, setOrderIdInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OrderTracking | null>(null);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = orderIdInput.trim().toUpperCase();
    setError('');
    setResult(null);
    setSearched(false);
    if (!cleaned) {
      setError('Masukkan ID Pesanan Anda (contoh: ORD-123456).');
      return;
    }
    setLoading(true);
    try {
      const found = await lookupOrderTracking(cleaned);
      setResult(found);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memeriksa status pesanan.');
    } finally {
      setLoading(false);
    }
  };

  const currentIdx = result ? ORDER_STATUS_LIST.indexOf(result.status) : -1;
  const waPhone = settings.cs_whatsapp || settings.whatsapp;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">Cek Status Pesanan</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <form onSubmit={handleSearch} className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Masukkan ID Pesanan
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={orderIdInput}
                onChange={(e) => setOrderIdInput(e.target.value.toUpperCase())}
                placeholder="Contoh: ORD-123456"
                className="flex-1 px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold uppercase focus:outline-none focus:border-sky-700"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shrink-0 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                Cek
              </button>
            </div>
            <p className="text-[10px] text-slate-400">
              Demi privasi, hanya status &amp; ringkasan transaksi yang ditampilkan tanpa nama/nomor HP/alamat pembeli.
            </p>
          </form>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-2xl bg-rose-50 border border-rose-100 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {searched && !result && !error && (
            <div className="text-center py-6 space-y-2 bg-slate-50 rounded-2xl px-4">
              <Clock className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                Pesanan tidak ditemukan
              </p>
              <p className="text-[11px] text-slate-500">
                Pastikan format ID benar (contoh: <span className="font-mono">ORD-123456</span>) atau hubungi admin toko via WhatsApp.
              </p>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="bg-slate-50 rounded-2xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-extrabold text-sky-800">
                    {result.order_id}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    {result.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Tanggal</span>
                    <span className="font-semibold text-slate-800">{result.order_date}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Pengiriman</span>
                    <span className="font-semibold text-slate-800">{result.delivery_method}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Jumlah Barang</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {result.item_count} pcs
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Total Transaksi</span>
                    <span className="font-extrabold text-sky-800 tabular-nums">
                      {formatRp(result.total_amount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status Stepper */}
              <div className="space-y-2.5 px-1">
                {ORDER_STATUS_LIST.map((step, idx) => {
                  const done = idx <= currentIdx;
                  const active = idx === currentIdx;
                  return (
                    <div key={step} className="flex items-center gap-3">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          done
                            ? active
                              ? 'bg-emerald-600 text-white ring-4 ring-emerald-100'
                              : 'bg-sky-700 text-white'
                            : 'bg-slate-200 text-slate-400'
                        }`}
                      >
                        {step === 'Dikirim' ? (
                          <Truck className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <span
                        className={`text-xs ${
                          active
                            ? 'font-extrabold text-emerald-700'
                            : done
                              ? 'font-semibold text-slate-800'
                              : 'text-slate-400'
                        }`}
                      >
                        {STEP_LABELS[step] || step}
                      </span>
                    </div>
                  );
                })}
              </div>

              {waPhone && (
                <a
                  href={buildWaLink(
                    waPhone,
                    `Halo Admin ${settings.store_name}, saya ingin konfirmasi pesanan dengan ID: ${result.order_id}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Tanya Admin via WhatsApp
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
