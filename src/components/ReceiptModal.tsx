import React from 'react';
import { Printer, X } from 'lucide-react';
import { Order, StoreSetting } from '../types';
import { formatRp } from '../lib/utils';

interface ReceiptModalProps {
  order: Omit<Order, 'id'>;
  settings: StoreSetting;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ order, settings, onClose }) => {
  const subtotal = order.items.reduce((sum, i) => sum + i.price * i.qty, 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl">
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
              <span>{order.customer_name}</span>
            </div>
            <div className="flex justify-between">
              <span>Pembayaran</span>
              <span className="font-semibold text-slate-900">{order.payment_method}</span>
            </div>
          </div>

          <div className="border-y border-dashed border-slate-300 py-3 space-y-2">
            {order.items.map((item) => (
              <div key={item.id} className="text-xs flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{item.name}</p>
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
            <div className="flex justify-between text-slate-600">
              <span>PPN 10%</span>
              <span className="tabular-nums">{formatRp(order.tax_amount)}</span>
            </div>
            <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-slate-200">
              <span>Grand Total</span>
              <span className="tabular-nums text-sky-800">{formatRp(order.total_amount)}</span>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-400 pt-1">
            Terima kasih telah berbelanja!
          </p>
        </div>

        <div className="px-5 pb-5 flex gap-2 print:hidden">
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
  );
};
