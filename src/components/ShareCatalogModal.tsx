import React from 'react';
import { X, Copy, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useStore } from '../context/StoreContext';
import { getPublicCatalogUrl } from '../lib/utils';

interface ShareCatalogModalProps {
  onClose: () => void;
}

export const ShareCatalogModal: React.FC<ShareCatalogModalProps> = ({ onClose }) => {
  const { settings, appUrl, showToast } = useStore();
  const catalogUrl = getPublicCatalogUrl(appUrl);
  const intro =
    settings.catalog_message?.trim() ||
    `Cek katalog lengkap ${settings.store_name}! Pesan cepat via WhatsApp:`;
  const shareText = `${intro}\n${catalogUrl}`;
  const encodedText = encodeURIComponent(shareText);
  const encodedUrl = encodeURIComponent(catalogUrl);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Teks & link katalog berhasil disalin', 'success');
    } catch {
      showToast('Gagal menyalin otomatis. Silakan salin manual.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">Share Katalog Toko</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-col items-center gap-2 bg-slate-50 rounded-2xl p-4">
            <div className="bg-white p-3 rounded-2xl shadow-sm">
              <QRCodeSVG value={catalogUrl} size={148} />
            </div>
            <p className="text-[11px] font-medium text-slate-500 text-center">
              Scan QR untuk membuka katalog publik {settings.store_name}
            </p>
            <p className="text-[10px] font-mono text-sky-700 break-all text-center px-2">
              {catalogUrl}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`https://wa.me/?text=${encodedText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold text-center transition-colors"
            >
              WhatsApp
            </a>
            <a
              href={`https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(intro)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold text-center transition-colors"
            >
              Telegram
            </a>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold text-center transition-colors"
            >
              Facebook
            </a>
            <a
              href={`https://twitter.com/intent/tweet?text=${encodedText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold text-center transition-colors"
            >
              Twitter / X
            </a>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Salin Teks &amp; Link Katalog
          </button>
        </div>
      </div>
    </div>
  );
};
