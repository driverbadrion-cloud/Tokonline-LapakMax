import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_ADMIN_PASSWORD, DEFAULT_SETTINGS, DEMO_PRODUCTS } from '../lib/defaultData';
import { hashPassword } from '../lib/security';
import {
  buildOrderWaMessage,
  formatLocalDate,
  generateOrderId,
  getCartItemKey,
  normalizeWaPhone,
} from '../lib/utils';
import {
  CartItem,
  DeliveryMethod,
  LIMITS,
  Order,
  OrderItem,
  OrderStatus,
  OrderTracking,
  PaymentMethod,
  Product,
  StoreSetting,
  ToastMessage,
} from '../types';

interface CreateOnlineOrderInput {
  customer_name: string;
  customer_phone: string;
  address: string;
  delivery_method: Exclude<DeliveryMethod, 'Kasir (POS)'>;
  payment_method: PaymentMethod;
  notes: string;
  proof_of_payment: string;
}

interface CreatePosOrderOptions {
  orderId?: string;
  customerName?: string;
  customerPhone?: string;
  cashReceived?: number;
  changeAmount?: number;
}

export interface LocalBackupPayload {
  version: 1;
  exportedAt: string;
  settings: StoreSetting;
  products: Product[];
  orders: Order[];
}

interface StoreContextValue {
  // Store data
  settings: StoreSetting;
  settingsLoaded: boolean;
  products: Product[];
  productsLoaded: boolean;
  orders: Order[];
  ordersLoaded: boolean;
  pendingOrderCount: number;
  appUrl: string;
  isCatalogOnlyMode: boolean;

  // Admin Gate (password only, stored locally)
  adminUnlocked: boolean;
  unlockAdmin: (password: string) => Promise<{ ok: boolean; error?: string }>;
  lockAdmin: () => void;
  updateAdminPassword: (newPassword: string) => Promise<void>;

  // Online Cart
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (product: Product, variant?: string, qtyToAdd?: number) => void;
  updateCartQty: (cartKey: string, qty: number) => void;
  removeFromCart: (cartKey: string) => void;
  clearCart: () => void;

  // Mutations
  saveSettings: (next: Partial<StoreSetting>) => Promise<void>;
  addProduct: (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateProduct: (
    id: string,
    input: Partial<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  quickUpdateProduct: (id: string, patch: { price: number; stock: number }) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  createOnlineOrder: (input: CreateOnlineOrderInput) => Promise<{
    order: Omit<Order, 'id'>;
    waMessage: string;
  }>;
  createPosOrder: (
    items: CartItem[],
    paymentMethod: PaymentMethod,
    options?: CreatePosOrderOptions | string
  ) => Promise<Omit<Order, 'id'>>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  updateOrderShipping: (orderId: string, shippingFee: number, newTotal: number) => Promise<void>;
  updateOrderCustomerPhone: (orderId: string, phone: string) => void;
  lookupOrderTracking: (orderId: string) => Promise<OrderTracking | null>;

  // Local Backup & Reset
  exportBackupData: () => LocalBackupPayload;
  importBackupData: (rawJson: string) => void;
  resetDemoData: () => void;

  // Toast notifications
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const SESSION_UNLOCK_KEY = 'toko_admin_unlocked';
const STORAGE_KEYS = {
  SETTINGS: 'toko_settings_v1',
  PRODUCTS: 'toko_products_v1',
  ORDERS: 'toko_orders_v1',
  ADMIN_HASH: 'toko_admin_pass_hash_v1',
} as const;

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`Failed to save ${key} to localStorage:`, err);
    return false;
  }
}

function sanitizeVariants(raw?: string[]): string[] {
  return Array.from(
    new Set(
      (Array.isArray(raw) ? raw : [])
        .map((v) => String(v).trim().slice(0, 40))
        .filter(Boolean)
    )
  ).slice(0, LIMITS.PRODUCT_VARIANTS_MAX);
}

function normalizeSettings(raw?: Partial<StoreSetting> | null): StoreSetting {
  const data = raw || {};
  return {
    ...DEFAULT_SETTINGS,
    ...data,
    store_name: String(data.store_name ?? DEFAULT_SETTINGS.store_name).trim().slice(0, LIMITS.STORE_NAME_MAX) || 'Toko Online',
    tagline: String(data.tagline ?? DEFAULT_SETTINGS.tagline).slice(0, LIMITS.STORE_TAGLINE_MAX),
    whatsapp: String(data.whatsapp ?? DEFAULT_SETTINGS.whatsapp).slice(0, LIMITS.ORDER_PHONE_MAX),
    cs_whatsapp: String(data.cs_whatsapp ?? DEFAULT_SETTINGS.cs_whatsapp).slice(0, LIMITS.ORDER_PHONE_MAX),
    address: String(data.address ?? DEFAULT_SETTINGS.address).slice(0, LIMITS.STORE_ADDRESS_MAX),
    logo_image: String(data.logo_image ?? DEFAULT_SETTINGS.logo_image).slice(0, LIMITS.STORE_LOGO_MAX),
    banner_image: String(data.banner_image ?? DEFAULT_SETTINGS.banner_image).slice(0, LIMITS.STORE_BANNER_MAX),
    preloved_note: String(data.preloved_note ?? DEFAULT_SETTINGS.preloved_note).slice(0, LIMITS.STORE_PRELOVED_MAX),
    categories: Array.isArray(data.categories)
      ? Array.from(new Set(data.categories.map((c) => String(c).trim().slice(0, 40)).filter(Boolean))).slice(0, LIMITS.STORE_CATEGORIES_MAX)
      : DEFAULT_SETTINGS.categories,
    qris_note: String(data.qris_note ?? DEFAULT_SETTINGS.qris_note).slice(0, 300),
    qris_image: String(data.qris_image ?? DEFAULT_SETTINGS.qris_image).slice(0, LIMITS.STORE_QRIS_IMAGE_MAX),
    bank_name: String(data.bank_name ?? DEFAULT_SETTINGS.bank_name).slice(0, 60),
    bank_number: String(data.bank_number ?? DEFAULT_SETTINGS.bank_number).slice(0, 50),
    bank_holder: String(data.bank_holder ?? DEFAULT_SETTINGS.bank_holder).slice(0, 100),
    catalog_message: String(data.catalog_message ?? DEFAULT_SETTINGS.catalog_message).slice(0, 600),
    ongkir: Math.max(0, Math.round(Number(data.ongkir ?? DEFAULT_SETTINGS.ongkir) || 0)),
    ad_video_1: String(data.ad_video_1 ?? DEFAULT_SETTINGS.ad_video_1).slice(0, 500),
    ad_video_2: String(data.ad_video_2 ?? DEFAULT_SETTINGS.ad_video_2).slice(0, 500),
    ad_video_3: String(data.ad_video_3 ?? DEFAULT_SETTINGS.ad_video_3).slice(0, 500),
    public_url: String(data.public_url ?? DEFAULT_SETTINGS.public_url ?? '').trim().slice(0, LIMITS.STORE_PUBLIC_URL_MAX),
    is_primary: true,
  };
}

function normalizeProductList(raw: unknown): Product[] {
  if (!Array.isArray(raw)) return DEMO_PRODUCTS;
  return raw
    .filter((item): item is Partial<Product> => Boolean(item && typeof item === 'object'))
    .map((p, idx) => ({
      id: String(p.id || `prd-${idx}-${Date.now()}`),
      name: String(p.name || 'Produk').trim().slice(0, LIMITS.PRODUCT_NAME_MAX),
      category: String(p.category || 'Umum').trim().slice(0, LIMITS.PRODUCT_CATEGORY_MAX),
      price: Math.max(0, Math.round(Number(p.price) || 0)),
      original_price: Math.max(0, Math.round(Number(p.original_price) || 0)),
      stock: Math.max(0, Math.round(Number(p.stock) || 0)),
      badge: String(p.badge || 'Ready').trim().slice(0, LIMITS.PRODUCT_BADGE_MAX),
      description: String(p.description || '').trim().slice(0, LIMITS.PRODUCT_DESCRIPTION_MAX),
      variants: sanitizeVariants(p.variants),
      image: String(p.image || '').slice(0, LIMITS.PRODUCT_IMAGE_MAX),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StoreSetting>(() =>
    normalizeSettings(safeReadJson<Partial<StoreSetting> | null>(STORAGE_KEYS.SETTINGS, null))
  );
  const [products, setProducts] = useState<Product[]>(() => {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.PRODUCTS) : null;
    if (!raw) return DEMO_PRODUCTS;
    try {
      return normalizeProductList(JSON.parse(raw));
    } catch {
      return DEMO_PRODUCTS;
    }
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    const loaded = safeReadJson<Order[]>(STORAGE_KEYS.ORDERS, []);
    return Array.isArray(loaded) ? loaded : [];
  });

  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [adminPasswordHash, setAdminPasswordHash] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.ADMIN_HASH) || '';
    } catch {
      return '';
    }
  });

  const [cart, setCart] = useState<CartItem[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [appUrl, setAppUrl] = useState('');

  const isCatalogOnlyMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return (
      params.get('katalog') === '1' ||
      window.location.pathname.replace(/\/$/, '') === '/katalog'
    );
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastMessage['type'] = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistWithNotice = useCallback(
    (key: string, value: unknown) => {
      const ok = safeWriteJson(key, value);
      if (!ok) {
        showToast(
          'Memori browser penuh! Hapus beberapa foto besar atau gunakan link gambar / Google Drive.',
          'error'
        );
      }
      return ok;
    },
    [showToast]
  );

  // Seed default products once into localStorage only if key doesn't exist
  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEYS.PRODUCTS)) {
        safeWriteJson(STORAGE_KEYS.PRODUCTS, DEMO_PRODUCTS);
      }
      if (!localStorage.getItem(STORAGE_KEYS.SETTINGS)) {
        safeWriteJson(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  // Optional server config fetch (works gracefully when absent on Vercel/Netlify)
  useEffect(() => {
    fetch('/api/config')
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        return res.ok && ct.includes('application/json') ? res.json() : null;
      })
      .then((data) => {
        if (data?.appUrl) setAppUrl(String(data.appUrl));
      })
      .catch(() => {
        // Fallback to window.location.origin
      });
  }, []);

  // Live sync across tabs in the same browser
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.SETTINGS && e.newValue) {
        try {
          setSettings(normalizeSettings(JSON.parse(e.newValue)));
        } catch {
          // ignore
        }
      } else if (e.key === STORAGE_KEYS.PRODUCTS && e.newValue) {
        try {
          setProducts(normalizeProductList(JSON.parse(e.newValue)));
        } catch {
          // ignore
        }
      } else if (e.key === STORAGE_KEYS.ORDERS && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setOrders(parsed as Order[]);
        } catch {
          // ignore
        }
      } else if (e.key === STORAGE_KEYS.ADMIN_HASH) {
        setAdminPasswordHash(e.newValue || '');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const pendingOrderCount = useMemo(
    () => orders.filter((o) => o.status.includes('Menunggu')).length,
    [orders]
  );

  // Admin password gate (100% local, zero Firebase Auth)
  const unlockAdmin = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = password.trim();
      if (!trimmed) {
        return { ok: false, error: 'Masukkan password admin terlebih dahulu.' };
      }

      const candidateHash = await hashPassword(trimmed);
      let expectedHash = adminPasswordHash;
      if (!expectedHash) {
        expectedHash = await hashPassword(DEFAULT_ADMIN_PASSWORD);
      }

      if (candidateHash !== expectedHash) {
        return { ok: false, error: 'Password admin salah.' };
      }

      setAdminUnlocked(true);
      try {
        sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
      } catch {
        // ignore
      }
      showToast('Akses admin berhasil dibuka', 'success');
      return { ok: true };
    },
    [adminPasswordHash, showToast]
  );

  const lockAdmin = useCallback(() => {
    setAdminUnlocked(false);
    try {
      sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    } catch {
      // ignore
    }
    showToast('Keluar dari mode admin', 'info');
  }, [showToast]);

  const updateAdminPassword = useCallback(async (newPassword: string) => {
    const trimmed = newPassword.trim();
    if (trimmed.length < 4) {
      throw new Error('Password minimal 4 karakter.');
    }
    const newHash = await hashPassword(trimmed);
    setAdminPasswordHash(newHash);
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_HASH, newHash);
    } catch {
      throw new Error('Gagal menyimpan password ke memori browser.');
    }
  }, []);

  // Cart helpers (composite key supports multiple variants of the same product)
  const addToCart = useCallback(
    (product: Product, variant?: string, qtyToAdd = 1) => {
      if (product.stock <= 0) {
        showToast('Stok produk sedang habis', 'error');
        return;
      }
      const cleanVariant = variant?.trim() || undefined;
      const cartKey = getCartItemKey(product.id, cleanVariant);
      const addQty = Math.max(1, Math.round(qtyToAdd));
      setCart((prev) => {
        const totalInCartForProduct = prev
          .filter((i) => i.id === product.id)
          .reduce((sum, i) => sum + i.qty, 0);
        const remainingStock = Math.max(0, product.stock - totalInCartForProduct);
        if (remainingStock <= 0) {
          showToast(`Stok ${product.name} hanya tersisa ${product.stock}`, 'info');
          return prev;
        }
        const safeAdd = Math.min(addQty, remainingStock);
        const existing = prev.find((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) === cartKey);
        if (existing) {
          return prev.map((i) =>
            (i.cartKey || getCartItemKey(i.id, i.variant)) === cartKey
              ? { ...i, qty: i.qty + safeAdd, stock: product.stock }
              : i
          );
        }
        return [
          ...prev,
          {
            id: product.id,
            cartKey,
            variant: cleanVariant,
            name: product.name,
            price: product.price,
            qty: safeAdd,
            image: product.image,
            stock: product.stock,
            badge: product.badge,
          },
        ];
      });
      const label = cleanVariant ? `${product.name} (${cleanVariant})` : product.name;
      showToast(`${label} masuk keranjang`, 'success');
    },
    [showToast]
  );

  const updateCartQty = useCallback((cartKey: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) {
        return prev.filter((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) !== cartKey);
      }
      const target = prev.find((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) === cartKey);
      if (!target) return prev;
      const otherVariantsQty = prev
        .filter((i) => i.id === target.id && (i.cartKey || getCartItemKey(i.id, i.variant)) !== cartKey)
        .reduce((sum, i) => sum + i.qty, 0);
      const maxAllowed = Math.max(1, target.stock - otherVariantsQty);
      return prev.map((i) => {
        if ((i.cartKey || getCartItemKey(i.id, i.variant)) !== cartKey) return i;
        return { ...i, qty: Math.min(qty, maxAllowed) };
      });
    });
  }, []);

  const removeFromCart = useCallback((cartKey: string) => {
    setCart((prev) =>
      prev.filter((i) => (i.cartKey || getCartItemKey(i.id, i.variant)) !== cartKey)
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.qty, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((sum, i) => sum + i.price * i.qty, 0), [cart]);

  // Local Storage Mutations
  const saveSettings = useCallback(
    async (next: Partial<StoreSetting>) => {
      const merged = normalizeSettings({
        ...settings,
        ...next,
        updatedAt: new Date().toISOString(),
      });
      setSettings(merged);
      persistWithNotice(STORAGE_KEYS.SETTINGS, merged);
    },
    [settings, persistWithNotice]
  );

  const addProduct = useCallback(
    async (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const created: Product = {
        id: `prd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: input.name.trim().slice(0, LIMITS.PRODUCT_NAME_MAX),
        category: input.category.trim().slice(0, LIMITS.PRODUCT_CATEGORY_MAX),
        price: Math.max(0, Math.round(Number(input.price) || 0)),
        original_price: Math.max(0, Math.round(Number(input.original_price) || 0)),
        stock: Math.max(0, Math.round(Number(input.stock) || 0)),
        badge: (input.badge || 'Ready').trim().slice(0, LIMITS.PRODUCT_BADGE_MAX),
        description: String(input.description || '').trim().slice(0, LIMITS.PRODUCT_DESCRIPTION_MAX),
        variants: sanitizeVariants(input.variants),
        image: (input.image || '').slice(0, LIMITS.PRODUCT_IMAGE_MAX),
        createdAt: now,
        updatedAt: now,
      };
      setProducts((prev) => {
        const next = [created, ...prev];
        persistWithNotice(STORAGE_KEYS.PRODUCTS, next);
        return next;
      });
    },
    [persistWithNotice]
  );

  const updateProduct = useCallback(
    async (id: string, input: Partial<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>>) => {
      const now = new Date().toISOString();
      setProducts((prev) => {
        const next = prev.map((existing) => {
          if (existing.id !== id) return existing;
          return {
            ...existing,
            name: (input.name ?? existing.name).trim().slice(0, LIMITS.PRODUCT_NAME_MAX),
            category: (input.category ?? existing.category).trim().slice(0, LIMITS.PRODUCT_CATEGORY_MAX),
            price: Math.max(0, Math.round(Number(input.price ?? existing.price) || 0)),
            original_price: Math.max(
              0,
              Math.round(Number(input.original_price ?? existing.original_price ?? 0) || 0)
            ),
            stock: Math.max(0, Math.round(Number(input.stock ?? existing.stock) || 0)),
            badge: (input.badge ?? existing.badge).trim().slice(0, LIMITS.PRODUCT_BADGE_MAX),
            description: String(input.description ?? existing.description ?? '')
              .trim()
              .slice(0, LIMITS.PRODUCT_DESCRIPTION_MAX),
            variants: sanitizeVariants(input.variants ?? existing.variants),
            image: (input.image ?? existing.image).slice(0, LIMITS.PRODUCT_IMAGE_MAX),
            updatedAt: now,
          };
        });
        persistWithNotice(STORAGE_KEYS.PRODUCTS, next);
        return next;
      });
    },
    [persistWithNotice]
  );

  const quickUpdateProduct = useCallback(
    async (id: string, patch: { price: number; stock: number }) => {
      const nextPrice = Math.max(0, Math.round(Number(patch.price) || 0));
      const nextStock = Math.max(0, Math.round(Number(patch.stock) || 0));
      const now = new Date().toISOString();
      setProducts((prev) => {
        const next = prev.map((p) =>
          p.id === id ? { ...p, price: nextPrice, stock: nextStock, updatedAt: now } : p
        );
        persistWithNotice(STORAGE_KEYS.PRODUCTS, next);
        return next;
      });
    },
    [persistWithNotice]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      setProducts((prev) => {
        const next = prev.filter((p) => p.id !== id);
        persistWithNotice(STORAGE_KEYS.PRODUCTS, next);
        return next;
      });
    },
    [persistWithNotice]
  );

  const decrementStockAggregated = useCallback(
    (itemsToDeduct: CartItem[]) => {
      const qtyByProductId = new Map<string, number>();
      itemsToDeduct.forEach((item) => {
        qtyByProductId.set(item.id, (qtyByProductId.get(item.id) || 0) + item.qty);
      });
      setProducts((prev) => {
        const next = prev.map((p) => {
          const deduct = qtyByProductId.get(p.id);
          if (!deduct) return p;
          return {
            ...p,
            stock: Math.max(0, p.stock - deduct),
            updatedAt: new Date().toISOString(),
          };
        });
        persistWithNotice(STORAGE_KEYS.PRODUCTS, next);
        return next;
      });
    },
    [persistWithNotice]
  );

  const createOnlineOrder = useCallback(
    async (input: CreateOnlineOrderInput) => {
      if (cart.length === 0) throw new Error('Keranjang belanja masih kosong.');

      const orderId = generateOrderId();
      const docId = `${orderId}-${Date.now().toString(36)}`;
      const shippingFee =
        input.delivery_method === 'Ambil Sendiri' || input.delivery_method === 'Luar Kota'
          ? 0
          : Math.max(0, Math.round(settings.ongkir));
      const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
      const totalAmount = subtotal + shippingFee;
      const status: OrderStatus = input.proof_of_payment
        ? 'Sudah Dibayar (Verifikasi)'
        : 'Menunggu Pembayaran';

      const items: OrderItem[] = cart.slice(0, LIMITS.ORDER_ITEMS_MAX).map((item) => {
        const mapped: OrderItem = {
          id: item.id,
          name: item.name.slice(0, LIMITS.PRODUCT_NAME_MAX),
          price: Math.round(item.price),
          qty: Math.max(1, Math.round(item.qty)),
          image: item.image.startsWith('data:') ? '' : item.image.slice(0, 300),
        };
        if (item.variant) mapped.variant = item.variant.slice(0, 40);
        return mapped;
      });
      const orderDate = formatLocalDate();
      const now = new Date().toISOString();

      const orderData: Order = {
        id: docId,
        order_id: orderId,
        customer_name: input.customer_name.trim().slice(0, LIMITS.ORDER_NAME_MAX),
        customer_phone: input.customer_phone.trim().slice(0, LIMITS.ORDER_PHONE_MAX),
        address: input.address.trim().slice(0, LIMITS.ORDER_ADDRESS_MAX),
        delivery_method: input.delivery_method,
        payment_method: input.payment_method,
        notes: input.notes.trim().slice(0, LIMITS.ORDER_NOTES_MAX),
        items,
        shipping_fee: shippingFee,
        tax_amount: 0,
        total_amount: totalAmount,
        status,
        proof_of_payment: (input.proof_of_payment || '').slice(0, LIMITS.ORDER_PROOF_MAX),
        order_date: orderDate,
        source: 'online',
        createdAt: now,
        updatedAt: now,
      };

      setOrders((prev) => {
        const next = [orderData, ...prev];
        persistWithNotice(STORAGE_KEYS.ORDERS, next);
        return next;
      });

      decrementStockAggregated(cart);

      const { id: _ignoreId, ...orderWithoutId } = orderData;
      const waMessage = buildOrderWaMessage(orderWithoutId, settings);

      // Best-effort optional backend webhook notification
      fetch('/api/notify-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          ownerPhone: normalizeWaPhone(settings.whatsapp),
          message: waMessage,
        }),
      }).catch(() => {
        // Silent when running on static hosting
      });

      clearCart();
      return { order: orderWithoutId, waMessage };
    },
    [cart, settings, clearCart, persistWithNotice, decrementStockAggregated]
  );

  const createPosOrder = useCallback(
    async (
      itemsInput: CartItem[],
      paymentMethod: PaymentMethod,
      options?: CreatePosOrderOptions | string
    ): Promise<Omit<Order, 'id'>> => {
      if (itemsInput.length === 0) throw new Error('Keranjang kasir masih kosong.');

      const opts: CreatePosOrderOptions =
        typeof options === 'string' ? { customerName: options } : options || {};
      const customerName =
        (opts.customerName || 'Pelanggan Kasir').trim().slice(0, LIMITS.ORDER_NAME_MAX) ||
        'Pelanggan Kasir';
      const cleanedPhone = normalizeWaPhone(opts.customerPhone || '');
      const customerPhone =
        cleanedPhone.length >= 5 ? cleanedPhone.slice(0, LIMITS.ORDER_PHONE_MAX) : '000000';

      const customOrderId = opts.orderId?.trim().toUpperCase();
      const orderId =
        customOrderId && LIMITS.ORDER_ID_PATTERN.test(customOrderId)
          ? customOrderId
          : generateOrderId();
      const docId = `${orderId}-${Date.now().toString(36)}`;
      const subtotal = itemsInput.reduce((sum, i) => sum + i.price * i.qty, 0);
      const taxAmount = Math.round(subtotal * 0.1);
      const totalAmount = subtotal + taxAmount;
      const cashReceived =
        paymentMethod === 'COD/Cash' && typeof opts.cashReceived === 'number' && opts.cashReceived > 0
          ? Math.round(opts.cashReceived)
          : undefined;
      const changeAmount =
        cashReceived !== undefined
          ? Math.max(0, Math.round(opts.changeAmount ?? cashReceived - totalAmount))
          : undefined;

      const items: OrderItem[] = itemsInput.slice(0, LIMITS.ORDER_ITEMS_MAX).map((item) => {
        const mapped: OrderItem = {
          id: item.id,
          name: item.name.slice(0, LIMITS.PRODUCT_NAME_MAX),
          price: Math.round(item.price),
          qty: Math.max(1, Math.round(item.qty)),
          image: item.image.startsWith('data:') ? '' : item.image.slice(0, 300),
        };
        if (item.variant) mapped.variant = item.variant.slice(0, 40);
        return mapped;
      });
      const orderDate = formatLocalDate();
      const now = new Date().toISOString();

      const orderData: Order = {
        id: docId,
        order_id: orderId,
        customer_name: customerName,
        customer_phone: customerPhone,
        address: 'Transaksi Langsung di Toko',
        delivery_method: 'Kasir (POS)',
        payment_method: paymentMethod,
        notes: 'Transaksi Kasir (POS)',
        items,
        shipping_fee: 0,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        ...(cashReceived !== undefined
          ? { cash_received: cashReceived, change_amount: changeAmount }
          : {}),
        status: 'Selesai',
        proof_of_payment: '',
        order_date: orderDate,
        source: 'pos',
        createdAt: now,
        updatedAt: now,
      };

      setOrders((prev) => {
        const next = [orderData, ...prev];
        persistWithNotice(STORAGE_KEYS.ORDERS, next);
        return next;
      });

      decrementStockAggregated(itemsInput);

      const { id: _ignoreId, ...orderWithoutId } = orderData;
      return orderWithoutId;
    },
    [persistWithNotice, decrementStockAggregated]
  );

  const updateOrderStatus = useCallback(
    async (orderDocId: string, status: OrderStatus) => {
      const now = new Date().toISOString();
      setOrders((prev) => {
        const next = prev.map((o) =>
          o.id === orderDocId ? { ...o, status, updatedAt: now } : o
        );
        persistWithNotice(STORAGE_KEYS.ORDERS, next);
        return next;
      });
    },
    [persistWithNotice]
  );

  const updateOrderShipping = useCallback(
    async (orderDocId: string, shippingFee: number, newTotal: number) => {
      const safeFee = Math.max(0, Math.round(shippingFee));
      const safeTotal = Math.max(0, Math.round(newTotal));
      const now = new Date().toISOString();
      setOrders((prev) => {
        const next = prev.map((o) =>
          o.id === orderDocId
            ? { ...o, shipping_fee: safeFee, total_amount: safeTotal, updatedAt: now }
            : o
        );
        persistWithNotice(STORAGE_KEYS.ORDERS, next);
        return next;
      });
    },
    [persistWithNotice]
  );

  const updateOrderCustomerPhone = useCallback(
    (orderCodeOrDocId: string, rawPhone: string) => {
      const cleaned = normalizeWaPhone(rawPhone);
      if (cleaned.length < 8) return;
      const safePhone = cleaned.slice(0, LIMITS.ORDER_PHONE_MAX);
      const now = new Date().toISOString();
      setOrders((prev) => {
        let changed = false;
        const next = prev.map((o) => {
          if (o.id === orderCodeOrDocId || o.order_id === orderCodeOrDocId) {
            if (o.customer_phone === safePhone) return o;
            changed = true;
            return { ...o, customer_phone: safePhone, updatedAt: now };
          }
          return o;
        });
        if (changed) {
          persistWithNotice(STORAGE_KEYS.ORDERS, next);
        }
        return changed ? next : prev;
      });
    },
    [persistWithNotice]
  );

  const lookupOrderTracking = useCallback(
    async (rawOrderId: string): Promise<OrderTracking | null> => {
      const normalized = rawOrderId.trim().toUpperCase();
      if (!LIMITS.ORDER_ID_PATTERN.test(normalized)) {
        throw new Error('Format ID Pesanan tidak valid. Contoh: ORD-123456');
      }
      const match = orders.find((o) => o.order_id.toUpperCase() === normalized);
      if (!match) return null;
      // Return strictly PII-free summary
      return {
        order_id: match.order_id,
        status: match.status,
        delivery_method: match.delivery_method,
        shipping_fee: match.shipping_fee,
        total_amount: match.total_amount,
        order_date: match.order_date,
        item_count: Math.max(1, match.items.reduce((sum, i) => sum + i.qty, 0)),
        updatedAt: match.updatedAt,
      };
    },
    [orders]
  );

  const exportBackupData = useCallback((): LocalBackupPayload => {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      products,
      orders,
    };
  }, [settings, products, orders]);

  const importBackupData = useCallback(
    (rawJson: string) => {
      let parsed: Partial<LocalBackupPayload>;
      try {
        parsed = JSON.parse(rawJson) as Partial<LocalBackupPayload>;
      } catch {
        throw new Error('File cadangan bukan format JSON yang valid.');
      }
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Struktur file cadangan tidak dikenali.');
      }
      if (parsed.settings && typeof parsed.settings === 'object') {
        const nextSettings = normalizeSettings(parsed.settings);
        setSettings(nextSettings);
        persistWithNotice(STORAGE_KEYS.SETTINGS, nextSettings);
      }
      if (Array.isArray(parsed.products)) {
        const nextProducts = normalizeProductList(parsed.products);
        setProducts(nextProducts);
        persistWithNotice(STORAGE_KEYS.PRODUCTS, nextProducts);
      }
      if (Array.isArray(parsed.orders)) {
        const nextOrders = parsed.orders as Order[];
        setOrders(nextOrders);
        persistWithNotice(STORAGE_KEYS.ORDERS, nextOrders);
      }
    },
    [persistWithNotice]
  );

  const resetDemoData = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setProducts(DEMO_PRODUCTS);
    setOrders([]);
    setCart([]);
    persistWithNotice(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    persistWithNotice(STORAGE_KEYS.PRODUCTS, DEMO_PRODUCTS);
    persistWithNotice(STORAGE_KEYS.ORDERS, []);
  }, [persistWithNotice]);

  const value: StoreContextValue = {
    settings,
    settingsLoaded: true,
    products,
    productsLoaded: true,
    orders,
    ordersLoaded: true,
    pendingOrderCount,
    appUrl,
    isCatalogOnlyMode,
    adminUnlocked,
    unlockAdmin,
    lockAdmin,
    updateAdminPassword,
    cart,
    cartCount,
    cartSubtotal,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    saveSettings,
    addProduct,
    updateProduct,
    quickUpdateProduct,
    deleteProduct,
    createOnlineOrder,
    createPosOrder,
    updateOrderStatus,
    updateOrderShipping,
    updateOrderCustomerPhone,
    lookupOrderTracking,
    exportBackupData,
    importBackupData,
    resetDemoData,
    toasts,
    showToast,
    dismissToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus digunakan di dalam StoreProvider');
  return ctx;
}
