import React, { useState } from 'react';
import { ShoppingBag, Lock } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider, useStore } from './context/StoreContext';
import { ToastContainer } from './components/ToastContainer';
import { StorefrontView } from './components/StorefrontView';
import { PosView } from './components/PosView';
import { ProductsAdminView } from './components/ProductsAdminView';
import { OrdersAdminView } from './components/OrdersAdminView';
import { SettingsAdminView } from './components/SettingsAdminView';
import { SpeedView } from './components/SpeedView';
import { AdminGate } from './components/AdminGate';
import { AppImage } from './components/AppImage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AppTab } from './types';

const AppShell: React.FC = () => {
  const {
    settings,
    products,
    pendingOrderCount,
    adminUnlocked,
    lockAdmin,
    isCatalogOnlyMode,
    toasts,
    dismissToast,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AppTab>('toko');

  // Public catalog-only mode (?katalog=1)
  if (isCatalogOnlyMode) {
    return (
      <div className="min-h-screen bg-slate-100">
        <StorefrontView />
        <OfflineIndicator />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  const tabs: Array<{ id: AppTab; label: string; count?: number; dot?: boolean }> = [
    { id: 'toko', label: '🌐 Toko Online' },
    { id: 'pos', label: '🛒 Kasir (POS)' },
    { id: 'produk', label: '📦 Produk', count: products.length },
    { id: 'pesanan', label: '📋 Pesanan', dot: pendingOrderCount > 0 },
    { id: 'pengaturan', label: '⚙️ Pembayaran' },
    { id: 'speed', label: '⚡ Speed' },
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 pt-2.5 pb-2 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {settings.logo_image ? (
                <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                  <AppImage src={settings.logo_image} alt={settings.store_name} />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-xl bg-sky-700 text-white flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                    {settings.store_name}
                  </span>
                  <span className="hidden sm:inline-flex px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                    Online &amp; POS
                  </span>
                </div>
                {settings.tagline && (
                  <p className="text-[11px] text-slate-500 truncate max-w-[240px] sm:max-w-md">
                    {settings.tagline}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton />
              {adminUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    lockAdmin();
                    setActiveTab('toko');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">🔒 Keluar Admin</span>
                  <span className="sm:hidden">Keluar</span>
                </button>
              )}
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-sky-700 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                  {tab.dot && (
                    <span
                      className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0"
                      title="Ada pesanan menunggu"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-5 py-4">
        {activeTab === 'toko' && <StorefrontView />}
        {activeTab === 'pos' && (
          <AdminGate tabLabel="Kasir (POS)">
            <PosView />
          </AdminGate>
        )}
        {activeTab === 'produk' && (
          <AdminGate tabLabel="Produk">
            <ProductsAdminView />
          </AdminGate>
        )}
        {activeTab === 'pesanan' && (
          <AdminGate tabLabel="Pesanan">
            <OrdersAdminView />
          </AdminGate>
        )}
        {activeTab === 'pengaturan' && (
          <AdminGate tabLabel="Pengaturan & Pembayaran">
            <SettingsAdminView />
          </AdminGate>
        )}
        {activeTab === 'speed' && (
          <AdminGate tabLabel="Speed Kompresi">
            <SpeedView />
          </AdminGate>
        )}
      </main>

      <OfflineIndicator />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
