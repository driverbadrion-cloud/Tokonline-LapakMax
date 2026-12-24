import React, { useState } from 'react';
import { Printer, X, MessageCircle, Copy, Check } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Order, StoreSetting } from '../types';
import {
  buildPosReceiptWaMessage,
  buildPosReceiptWaUrl,
  formatRp,
  hasValidCustomerWa,
  normalizeWaPhone,
} from '../lib/utils';

interface ReceiptModalProps {
  order: Omit<Order, 'id'>;
  settings: StoreSetting;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ order, settings, onClose }) => {
  const { updateOrderCustomerPhone, showToast } = useStore();
  const subtotal = order.items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const initialPhone =
    order.customer_phone && order.customer_phone !== '000000'
      ? order.customer_phone
      : '';
  const [waPhone, setWaPhone] = useState(initialPhone);
  const [copied, setCopied] = useState(false);

  const normalizedPhone = normalizeWaPhone(waPhone);
  const validWa = hasValidCustomerWa(waPhone);
  const waText = buildPosReceiptWaMessage(order, settings);
  const waHref = buildPosReceiptWaUrl(order, settings, waPhone);

  const handleWaClick = () => {
    if (validWa && normalizedPhone !== order.customer_phone) {
      updateOrderCustomerPhone(order.order_id, waPhone);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(waText);
      setCopied(true);
      showToast('Teks struk digital disalin', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Gagal menyalin teks struk', 'error');
    }
  };

  const hasCashDetails =
    order.payment_method === 'COD/Cash' &&
    typeof order.cash_received === 'number' &&
    order.cash_received > 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl my-auto">
        <div id="pos-receipt-print" className="p-6 space-y-4 text-slate-900">
          <div className="text-center border-b border-dashed border-slate-300 pb-3">
            <h3 className="text-base font-extrabold">{settings.store_name}</h3>
            {settings.address && (
              <p className="text-[11px] text-slate-500 mt-0.5">{settings.address}</p>
            )}
            {settings.whatsapp && (
              <p className="text-[11px] text-slate-500">WA: {settings.whatsapp}</p>
            )}
          </div>

          <div className="text-[11px] space-y-1 text-slate-600">
            <div className="flex justify-between">
              <span>No. Struk</span>
              <span className="font-mono font-semibold text-slate-900">{order.order_id}</span>
            </div>
            <div className="flex justify-between">
              <span>Tanggal</span>
              <span>{order.order_date}</span>
            </div>
            <div className="flex justify-between">
              <span>Pelanggan</span>
              <span className="truncate max-w-[180px] text-right">{order.customer_name}</span>
            </div>
            <div className="flex justify-between">
              <span>Pembayaran</span>
              <span className="font-semibold text-slate-900">{order.payment_method}</span>
            </div>
          </div>

          <div className="border-y border-dashed border-slate-300 py-3 space-y-2">
            {order.items.map((item, idx) => (
              <div key={`${item.id}-${item.variant || ''}-${idx}`} className="text-xs flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {item.name}
                    {item.variant ? (
                      <span className="font-normal text-slate-500"> ({item.variant})</span>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {item.qty} x {formatRp(item.price)}
                  </p>
                </div>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatRp(item.price * item.qty)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatRp(subtotal)}</span>
            </div>
            {order.shipping_fee > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Ongkir</span>
                <span className="tabular-nums">{formatRp(order.shipping_fee)}</span>
              </div>
            )}
            {order.tax_amount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>PPN 10%</span>
                <span className="tabular-nums">{formatRp(order.tax_amount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-slate-200">
              <span>Grand Total</span>
              <span className="tabular-nums text-sky-800">{formatRp(order.total_amount)}</span>
            </div>
            {hasCashDetails && (
              <div className="pt-1.5 space-y-1 text-[11px] border-t border-dashed border-slate-200">
                <div className="flex justify-between text-slate-600">
                  <span>Tunai Diterima</span>
                  <span className="tabular-nums font-semibold text-slate-900">
                    {formatRp(order.cash_received || 0)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Kembalian</span>
                  <span className="tabular-nums">{formatRp(order.change_amount || 0)}</span>
                </div>
              </div>
            )}
          </div>

          <p className="text-center text-[11px] text-slate-400 pt-1">
            Terima kasih telah berbelanja!
          </p>
        </div>

        {/* WhatsApp Digital Receipt Input + Actions */}
        <div className="px-5 pb-5 space-y-2.5 print:hidden">
          <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-3 space-y-2">
            <label className="block text-[11px] font-semibold text-emerald-900">
              Kirim Struk Digital ke WhatsApp Pembeli
            </label>
            <div>
              <input
                type="tel"
                inputMode="tel"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="No. WA pembeli (mis. 08123456789)"
                className={`w-full px-3 py-2 rounded-xl bg-white border text-xs focus:outline-none ${
                  waPhone.trim()
                    ? validWa
                      ? 'border-emerald-500 focus:border-emerald-600'
                      : 'border-amber-400 focus:border-amber-500'
                    : 'border-emerald-200 focus:border-emerald-600'
                }`}
              />
              {waPhone.trim() && (
                <p
                  className={`text-[10px] font-medium mt-1 px-0.5 ${
                    validWa ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {validWa
                    ? `✓ Tujuan: +${normalizedPhone} (disimpan otomatis ke riwayat)`
                    : 'Masukkan minimal 8 digit nomor WhatsApp'}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleWaClick}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {validWa ? 'Kirim ke WA Pembeli' : 'Bagikan via WA'}
              </a>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors shrink-0"
                title="Salin teks struk digital"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Disalin' : 'Salin'}
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition-colors"
            >
              <Printer className="w-4 h-4" />
              🖨️ Cetak Struk
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              <X className="w-4 h-4" />
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
