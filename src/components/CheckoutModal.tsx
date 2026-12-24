import React, { useState } from 'react';
import {
  X,
  Copy,
  Upload,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  Loader2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { COMPRESSION_PRESETS, compressImageFast } from '../lib/imageCompression';
import { buildWaLink, formatBytes, formatRp } from '../lib/utils';
import { DELIVERY_OPTIONS, DeliveryMethod, Order, PaymentMethod } from '../types';

interface CheckoutModalProps {
  onClose: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({ onClose }) => {
  const { settings, cart, cartSubtotal, createOnlineOrder, showToast } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<Exclude<DeliveryMethod, 'Kasir (POS)'>>('Kurir Toko');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [proofDataUrl, setProofDataUrl] = useState('');
  const [proofInfo, setProofInfo] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [successOrder, setSuccessOrder] = useState<{
    order: Omit<Order, 'id'>;
    waLink: string;
  } | null>(null);

  const shippingFee =
    deliveryMethod === 'Ambil Sendiri' || deliveryMethod === 'Luar Kota'
      ? 0
      : Math.max(0, settings.ongkir);
  const totalAmount = cartSubtotal + shippingFee;

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(settings.bank_number);
      showToast('Nomor rekening disalin', 'success');
    } catch {
      showToast('Gagal menyalin nomor rekening', 'error');
    }
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const result = await compressImageFast(file, COMPRESSION_PRESETS.proof);
      setProofDataUrl(result.dataUrl);
      setProofInfo(
        `${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (${result.elapsedMs.toFixed(0)} ms)`
      );
      showToast('Bukti bayar dikompres & siap diunggah', 'success');
    } catch (err) {
      console.error(err);
      showToast('Gagal memproses gambar bukti bayar', 'error');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      showToast('Nama lengkap wajib diisi', 'error');
      return;
    }
    if (!customerPhone.trim() || customerPhone.trim().length < 5) {
      showToast('Nomor WhatsApp/HP wajib diisi', 'error');
      return;
    }
    if (deliveryMethod !== 'Ambil Sendiri' && !address.trim()) {
      showToast('Alamat lengkap wajib diisi untuk pengiriman', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const { order, waMessage } = await createOnlineOrder({
        customer_name: customerName,
        customer_phone: customerPhone,
        address: address || (deliveryMethod === 'Ambil Sendiri' ? 'Ambil di Toko' : ''),
        delivery_method: deliveryMethod,
        payment_method: paymentMethod,
        notes,
        proof_of_payment: proofDataUrl,
      });
      const waLink = buildWaLink(settings.whatsapp, waMessage);
      setSuccessOrder({ order, waLink });
      showToast(`Pesanan ${order.order_id} berhasil disimpan!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Gagal mengirim pesanan. Silakan coba lagi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
          <h3 className="text-sm font-bold text-slate-900">
            {successOrder ? 'Pesanan Berhasil Dibuat' : 'Form Pemesanan & Bukti Bayar'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {successOrder ? (
          <div className="p-6 space-y-4 overflow-y-auto text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <p className="text-xs text-slate-500">ID Pesanan Anda</p>
              <p className="text-lg font-extrabold text-sky-800 font-mono mt-0.5">
                {successOrder.order.order_id}
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Pesanan sudah tercatat di sistem toko dengan status{' '}
                <span className="font-semibold text-slate-900">{successOrder.order.status}</span>.
                Simpan ID pesanan di atas untuk mengecek status lewat tombol <strong>Cek Pesanan</strong> di halaman katalog, lalu kirim rincian ke WhatsApp admin.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 text-left text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Nama</span>
                <span className="font-semibold text-slate-900">{successOrder.order.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pengiriman</span>
                <span className="font-semibold text-slate-900">{successOrder.order.delivery_method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pembayaran</span>
                <span className="font-semibold text-slate-900">{successOrder.order.payment_method}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200">
                <span className="text-slate-600 font-semibold">Total</span>
                <span className="font-extrabold text-sky-800 tabular-nums">
                  {formatRp(successOrder.order.total_amount)}
                </span>
              </div>
            </div>

            <a
              href={successOrder.waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              📲 Kirim Pesanan ke WhatsApp Admin
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              Kembali ke Katalog
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  No. WhatsApp / HP *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Metode Pengiriman
              </label>
              <select
                value={deliveryMethod}
                onChange={(e) =>
                  setDeliveryMethod(e.target.value as Exclude<DeliveryMethod, 'Kasir (POS)'>)
                }
                className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
              >
                {DELIVERY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {deliveryMethod === 'Luar Kota' && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2">
                <div className="flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    Ongkir untuk pengiriman <strong>Luar Kota</strong> akan dikonfirmasi admin sesuai berat &amp; kota tujuan.
                  </p>
                </div>
                <a
                  href={buildWaLink(
                    settings.whatsapp,
                    `Halo Admin ${settings.store_name}, saya mau tanya ongkir luar kota ke alamat: ${address || '(sebutkan kota/kecamatan)'}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold"
                >
                  💬 Tanya Ongkir ke Admin
                </a>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alamat Lengkap {deliveryMethod !== 'Ambil Sendiri' ? '*' : '(opsional)'}
              </label>
              <textarea
                rows={2}
                required={deliveryMethod !== 'Ambil Sendiri'}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Nama jalan, nomor rumah, RT/RW, kecamatan, kota"
                className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan (opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Warna, ukuran, jam kirim, dll."
                className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-sky-700"
              />
            </div>

            {/* Payment Method */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Pilihan Pembayaran
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'QRIS', label: '📲 QRIS' },
                    { id: 'Transfer Bank', label: '🏦 Transfer Bank' },
                    { id: 'COD/Cash', label: '💵 COD/Cash' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentMethod(opt.id)}
                    className={`py-2.5 px-2 rounded-2xl text-[11px] font-semibold border transition-colors ${
                      paymentMethod === opt.id
                        ? 'bg-sky-700 text-white border-sky-700 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {paymentMethod === 'QRIS' && (
                <div className="bg-slate-50 rounded-2xl p-3.5 text-center space-y-2">
                  {settings.qris_image ? (
                    <img
                      src={settings.qris_image}
                      alt="Kode QRIS"
                      className="max-h-52 mx-auto rounded-xl object-contain bg-white p-2 shadow-xs"
                    />
                  ) : (
                    <p className="text-[11px] text-slate-500 py-2">
                      Gambar QRIS belum diunggah oleh admin. Silakan konfirmasi via WhatsApp.
                    </p>
                  )}
                  {settings.qris_note && (
                    <p className="text-[11px] text-slate-600">{settings.qris_note}</p>
                  )}
                </div>
              )}

              {paymentMethod === 'Transfer Bank' && (
                <div className="bg-slate-50 rounded-2xl p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bank</span>
                    <span className="font-bold text-slate-900">{settings.bank_name || '-'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">No. Rekening</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-sky-800">
                        {settings.bank_number || '-'}
                      </span>
                      {settings.bank_number && (
                        <button
                          type="button"
                          onClick={handleCopyAccount}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-100 text-sky-800 text-[10px] font-semibold hover:bg-sky-200"
                        >
                          <Copy className="w-3 h-3" />
                          Salin
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Atas Nama</span>
                    <span className="font-semibold text-slate-900">{settings.bank_holder || '-'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Proof of Payment Upload */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Unggah Bukti Bayar (opsional)
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-600 transition-colors">
                {compressing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-sky-700" />
                    Mengompres gambar...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 text-sky-700" />
                    {proofDataUrl ? 'Ganti Bukti Transfer' : 'Pilih Foto Bukti Transfer'}
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadProof}
                  className="hidden"
                />
              </label>
              {proofInfo && (
                <p className="text-[11px] text-emerald-700 font-medium">
                  Kompresi selesai: {proofInfo}
                </p>
              )}
              {proofDataUrl && (
                <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-slate-100 mt-1">
                  <img src={proofDataUrl} alt="Bukti bayar" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setProofDataUrl('');
                      setProofInfo('');
                    }}
                    className="absolute top-1 right-1 p-1 rounded-lg bg-slate-900/75 text-white"
                    aria-label="Hapus bukti"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Summary */}
            <div className="bg-slate-50 rounded-2xl p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal ({cart.reduce((s, i) => s + i.qty, 0)} barang)</span>
                <span className="tabular-nums font-medium">{formatRp(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Ongkir ({deliveryMethod})</span>
                <span className="tabular-nums font-medium">
                  {deliveryMethod === 'Luar Kota' ? 'Konfirmasi Admin' : formatRp(shippingFee)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-extrabold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums text-sky-800">{formatRp(totalAmount)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || compressing}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              {submitting ? 'Memproses Pesanan...' : '✅ Kirim Pesanan Sekarang'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
