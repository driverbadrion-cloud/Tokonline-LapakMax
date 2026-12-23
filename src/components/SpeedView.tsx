import React, { useState } from 'react';
import { Zap, Upload, Loader2 } from 'lucide-react';
import {
  COMPRESSION_PRESETS,
  CompressionResult,
  compressImageFast,
  compressImageLegacy,
} from '../lib/imageCompression';
import { formatBytes } from '../lib/utils';

export const SpeedView: React.FC = () => {
  const [running, setRunning] = useState(false);
  const [legacyRes, setLegacyRes] = useState<CompressionResult | null>(null);
  const [fastRes, setFastRes] = useState<CompressionResult | null>(null);
  const [error, setError] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRunning(true);
    setError('');
    try {
      const legacy = await compressImageLegacy(file, COMPRESSION_PRESETS.product);
      const fast = await compressImageFast(file, COMPRESSION_PRESETS.product);
      setLegacyRes(legacy);
      setFastRes(fast);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan uji kecepatan.');
    } finally {
      setRunning(false);
    }
  };

  const speedup =
    legacyRes && fastRes && fastRes.elapsedMs > 0
      ? (legacyRes.elapsedMs / fastRes.elapsedMs).toFixed(2)
      : null;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Uji Kecepatan Kompresi Gambar
            </h2>
            <p className="text-xs text-slate-500">
              Bandingkan metode lama (FileReader + Image + kanvas penuh) vs metode cepat (createImageBitmap) di browser Anda.
            </p>
          </div>
        </div>

        <label className="flex items-center justify-center gap-2 py-6 px-4 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/50 hover:bg-sky-50 cursor-pointer text-xs font-semibold text-sky-800 transition-colors">
          {running ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Menguji kedua metode kompresi...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" />
              Pilih Gambar dari Perangkat untuk Diuji
            </>
          )}
          <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </label>

        {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
      </div>

      {legacyRes && fastRes && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-sky-700 to-emerald-600 text-white rounded-3xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-sky-100">Rasio Percepatan</p>
              <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                {Number(speedup) >= 1
                  ? `${speedup}× lebih cepat`
                  : `${(fastRes.elapsedMs / legacyRes.elapsedMs).toFixed(2)}× selisih`}
              </p>
            </div>
            <div className="text-xs space-y-1 text-right tabular-nums">
              <p>
                Ukuran asli: <strong>{formatBytes(fastRes.originalSize)}</strong> ({fastRes.originalWidth}×{fastRes.originalHeight})
              </p>
              <p>
                Hasil kompres: <strong>{formatBytes(fastRes.compressedSize)}</strong> ({fastRes.width}×{fastRes.height}, hemat {fastRes.savingsPercent}%)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">Metode Lama</h3>
                <span className="text-sm font-extrabold text-amber-700 tabular-nums">
                  {legacyRes.elapsedMs.toFixed(1)} ms
                </span>
              </div>
              <div className="aspect-square max-h-60 mx-auto rounded-2xl overflow-hidden bg-slate-100">
                <img
                  src={legacyRes.dataUrl}
                  alt="Hasil metode lama"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-[11px] text-slate-500 text-center tabular-nums">
                {formatBytes(legacyRes.compressedSize)} · Hemat {legacyRes.savingsPercent}%
              </p>
            </div>

            <div className="bg-white rounded-3xl p-4 shadow-sm space-y-3 border border-emerald-200">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-emerald-700">Metode Cepat (Aktif)</h3>
                <span className="text-sm font-extrabold text-emerald-700 tabular-nums">
                  {fastRes.elapsedMs.toFixed(1)} ms
                </span>
              </div>
              <div className="aspect-square max-h-60 mx-auto rounded-2xl overflow-hidden bg-slate-100">
                <img
                  src={fastRes.dataUrl}
                  alt="Hasil metode cepat"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-[11px] text-slate-500 text-center tabular-nums">
                {formatBytes(fastRes.compressedSize)} · Hemat {fastRes.savingsPercent}%
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
