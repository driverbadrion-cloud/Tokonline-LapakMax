import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ShieldCheck, LogIn } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface AdminGateProps {
  children: React.ReactNode;
  tabLabel: string;
}

export const AdminGate: React.FC<AdminGateProps> = ({ children, tabLabel }) => {
  const { adminUnlocked, isGoogleAdmin, unlockAdmin, signInAdminGoogle, user } = useStore();
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  if (adminUnlocked) {
    return (
      <div className="space-y-4">
        {!isGoogleAdmin && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Sinkronisasi Database Admin Belum Terhubung</p>
                <p className="text-amber-800 mt-0.5">
                  Masuk dengan akun Google pemilik toko agar dapat membaca pesanan dan menyimpan perubahan ke Firestore.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                setGoogleLoading(true);
                await signInAdminGoogle();
                setGoogleLoading(false);
              }}
              disabled={googleLoading}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              {googleLoading ? 'Menghubungkan...' : 'Hubungkan Google Admin'}
            </button>
          </div>
        )}
        {children}
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await unlockAdmin(password);
    setLoading(false);
    if (!result.ok) {
      setError(result.error || 'Password tidak valid.');
    } else {
      setPassword('');
    }
  };

  return (
    <div className="max-w-md mx-auto my-8 bg-white rounded-3xl shadow-sm border border-slate-200/70 p-6 space-y-5">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Area Admin — {tabLabel}</h2>
        <p className="text-xs text-slate-500">
          Masukkan password admin untuk mengelola {tabLabel.toLowerCase()}. Pembeli hanya dapat mengakses halaman Toko Online.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Password Admin
          </label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password admin"
              autoFocus
              className="w-full px-3.5 py-2.5 pr-10 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-700"
            />
            <button
              type="button"
              onClick={() => setShowPass((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              aria-label="Lihat password"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {error && <p className="mt-1.5 text-xs text-rose-600 font-medium">{error}</p>}
          <p className="mt-1.5 text-[11px] text-slate-400">
            Default awal: <span className="font-mono font-semibold text-slate-600">admin123</span> (dapat diganti di tab Pengaturan).
          </p>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-2xl bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 transition-colors disabled:opacity-60"
        >
          {loading ? 'Memeriksa...' : '🔓 Buka Akses Admin'}
        </button>
      </form>

      <div className="pt-3 border-t border-slate-100">
        {isGoogleAdmin && user ? (
          <p className="text-[11px] text-center text-emerald-700 font-medium">
            Terhubung sebagai {user.email}
          </p>
        ) : (
          <button
            type="button"
            onClick={async () => {
              setGoogleLoading(true);
              await signInAdminGoogle();
              setGoogleLoading(false);
            }}
            disabled={googleLoading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors disabled:opacity-60"
          >
            <LogIn className="w-3.5 h-3.5" />
            {googleLoading ? 'Menghubungkan...' : 'Masuk Akun Google Pemilik'}
          </button>
        )}
      </div>
    </div>
  );
};
