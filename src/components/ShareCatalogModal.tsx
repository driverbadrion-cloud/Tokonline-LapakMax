import React, { useState } from 'react';
import { X, Copy, Share2, ExternalLink, AlertCircle, Link2, Save } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useStore } from '../context/StoreContext';
import { getPublicCatalogUrl } from '../lib/utils';

interface ShareCatalogModalProps {
  onClose: () => void;
}

export const ShareCatalogModal: React.FC<ShareCatalogModalProps> = ({ onClose }) => {
  const { settings, appUrl, adminUnlocked, saveSettings, showToast } = useStore();
  const [catalogUrl, setCatalogUrl] = useState(() =>
    getPublicCatalogUrl(appUrl, settings.public_url)
  );
  const [savingUrl, setSavingUrl] = useState(false);

  const rawTrimmed = catalogUrl.trim();
  const normalizedInput =
    rawTrimmed && !rawTrimmed.startsWith('http://') && !rawTrimmed.startsWith('https://')
      ? `https://${rawTrimmed}`
      : rawTrimmed;
  const trimmedUrl = normalizedInput || getPublicCatalogUrl(appUrl, settings.public_url);
  const isTempPreviewHost = trimmedUrl.includes('ais-dev-') || trimmedUrl.includes('ais-pre-');
  const isDirtyUrl = adminUnlocked && normalizedInput !== (settings.public_url || '').trim();

  const handleSavePublicUrl = async () => {
    if (!trimmedUrl.startsWith('https://') && !trimmedUrl.startsWith('http://')) {
      showToast('Masukkan alamat web yang valid (mis. https://tokoku.vercel.app/?katalog=1)', 'error');
      return;
    }
    setSavingUrl(true);
    try {
      const finalUrl = getPublicCatalogUrl(appUrl, trimmedUrl);
      await saveSettings({ public_url: finalUrl });
      setCatalogUrl(finalUrl);
      showToast('Link katalog publik berhasil disimpan!', 'success');
    } catch {
      showToast('Gagal menyimpan link katalog publik.', 'error');
    } finally {
      setSavingUrl(false);
    }
  };

  const intro =
    settings.catalog_message?.trim() ||
    `Cek katalog lengkap ${settings.store_name}! Pesan cepat via WhatsApp:`;
  // Blank line before URL helps WhatsApp detect & auto-link it reliably
  const shareText = `${intro}\n\n${trimmedUrl}`;
  const encodedText = encodeURIComponent(shareText);
  const encodedUrl = encodeURIComponent(trimmedUrl);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label, 'success');
    } catch {
      showToast('Gagal menyalin otomatis. Silakan salin manual.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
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

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-col items-center gap-2 bg-slate-50 rounded-2xl p-4">
            <div className="bg-white p-3 rounded-2xl shadow-sm">
              <QRCodeSVG value={trimmedUrl} size={140} />
            </div>
            <p className="text-[11px] font-medium text-slate-500 text-center">
              Scan QR untuk membuka katalog publik {settings.store_name}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-slate-700">
              Link Katalog Publik (bisa diubah sesuai URL hasil Publish)
            </label>
            <div className="flex gap-1.5">
              <input
                type="url"
                value={catalogUrl}
                onChange={(e) => setCatalogUrl(e.target.value)}
                placeholder="https://domain-anda.run.app/?katalog=1"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-sky-800 focus:outline-none focus:border-sky-700"
              />
              <a
                href={trimmedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 shrink-0"
                title="Uji buka link katalog"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {isDirtyUrl && (
                <button
                  type="button"
                  disabled={savingUrl}
                  onClick={handleSavePublicUrl}
                  className="inline-flex items-center justify-center gap-1 px-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold shrink-0 disabled:opacity-50"
                  title="Simpan sebagai link katalog permanen"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan
                </button>
              )}
            </div>
          </div>

          {isTempPreviewHost && (
            <div className="flex items-start gap-2 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                Link masih memakai alamat pratinjau sementara (rawan meminta login atau gagal terbuka di HP pembeli). Agar katalog terbuka lancar di WhatsApp tanpa kendala halaman tidak ditemukan, upload proyek ini ke <strong>Vercel / Netlify</strong> gratis (konfigurasi <code>vercel.json</code>, <code>netlify.toml</code>, dan <code>_redirects</code> sudah siap), lalu tempel URL publiknya di atas (<code>/?katalog=1</code>).
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`https://api.whatsapp.com/send?text=${encodedText}`}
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

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleCopy(trimmedUrl, 'Link katalog saja berhasil disalin')}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
            >
              <Link2 className="w-3.5 h-3.5" />
              Salin Link Saja
            </button>
            <button
              type="button"
              onClick={() => handleCopy(shareText, 'Teks & link katalog berhasil disalin')}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin Teks + Link
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
