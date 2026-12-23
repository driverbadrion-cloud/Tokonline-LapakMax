import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  getQuotaUpgradeLink,
  googleProvider,
  handleFirestoreError,
  hashPassword,
  isQuotaExceededError,
  testConnection,
} from '../lib/firebase';
import { DEFAULT_ADMIN_PASSWORD, DEFAULT_SETTINGS, DEMO_PRODUCTS } from '../lib/defaultData';
import {
  buildOrderWaMessage,
  formatLocalDate,
  generateOrderId,
  normalizeWaPhone,
} from '../lib/utils';
import {
  CartItem,
  DeliveryMethod,
  Order,
  OrderItem,
  OrderStatus,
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

interface StoreContextValue {
  // Store data
  settings: StoreSetting;
  settingsLoaded: boolean;
  hasFirestoreSettings: boolean;
  products: Product[];
  productsLoaded: boolean;
  usingDemoProducts: boolean;
  orders: Order[];
  ordersLoaded: boolean;
  pendingOrderCount: number;
  appUrl: string;
  isCatalogOnlyMode: boolean;

  // Auth & Admin Gate
  user: User | null;
  authReady: boolean;
  isGoogleAdmin: boolean;
  adminUnlocked: boolean;
  unlockAdmin: (password: string) => Promise<{ ok: boolean; error?: string }>;
  lockAdmin: () => void;
  signInAdminGoogle: () => Promise<boolean>;
  signOutAdminGoogle: () => Promise<void>;
  updateAdminPassword: (newPassword: string) => Promise<void>;

  // Online Cart
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (product: Product) => void;
  updateCartQty: (productId: string, qty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;

  // Mutations
  saveSettings: (next: Partial<StoreSetting>) => Promise<void>;
  addProduct: (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateProduct: (
    id: string,
    input: Partial<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  seedDemoCatalog: () => Promise<void>;
  createOnlineOrder: (input: CreateOnlineOrderInput) => Promise<{
    order: Omit<Order, 'id'>;
    waMessage: string;
  }>;
  createPosOrder: (
    items: CartItem[],
    paymentMethod: PaymentMethod,
    customerName?: string
  ) => Promise<Omit<Order, 'id'>>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  updateOrderShipping: (orderId: string, shippingFee: number, newTotal: number) => Promise<void>;

  // Toast notifications
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const SESSION_UNLOCK_KEY = 'toko_admin_unlocked';

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StoreSetting>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [hasFirestoreSettings, setHasFirestoreSettings] = useState(false);

  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isGoogleAdmin, setIsGoogleAdmin] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [adminPasswordHash, setAdminPasswordHash] = useState<string>('');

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

  const handleDbError = useCallback(
    (err: unknown, op: OperationType, path: string) => {
      if (isQuotaExceededError(err)) {
        showToast(
          `Kuota Firestore harian penuh. Reset besok pukul 00:00 PT. Detail: ${getQuotaUpgradeLink()}`,
          'error'
        );
      }
      handleFirestoreError(err, op, path);
    },
    [showToast]
  );

  // Startup connection check & server config fetch
  useEffect(() => {
    testConnection();
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.appUrl) setAppUrl(String(data.appUrl));
      })
      .catch(() => {
        // Fallback to window.location.origin
      });
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.emailVerified) {
        if (currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
          setIsGoogleAdmin(true);
        } else {
          try {
            const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
            setIsGoogleAdmin(adminDoc.exists());
          } catch {
            setIsGoogleAdmin(false);
          }
        }
      } else {
        setIsGoogleAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Subscribe to public StoreSetting
  useEffect(() => {
    const path = 'store_settings/primary';
    const ref = doc(db, 'store_settings', 'primary');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<StoreSetting>;
          setSettings({
            ...DEFAULT_SETTINGS,
            ...data,
            categories: Array.isArray(data.categories) ? data.categories : DEFAULT_SETTINGS.categories,
            ongkir: typeof data.ongkir === 'number' ? data.ongkir : DEFAULT_SETTINGS.ongkir,
            is_primary: true,
          });
          setHasFirestoreSettings(true);
        } else {
          setSettings(DEFAULT_SETTINGS);
          setHasFirestoreSettings(false);
        }
        setSettingsLoaded(true);
      },
      (err) => {
        console.warn('Settings snapshot error:', err.message);
        setSettingsLoaded(true);
      }
    );
    return unsub;
  }, []);

  // Subscribe to public Products catalog
  useEffect(() => {
    const q = query(collection(db, 'products'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Product[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            category: String(data.category || ''),
            price: Number(data.price || 0),
            stock: Number(data.stock || 0),
            badge: String(data.badge || 'Ready'),
            image: String(data.image || ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });
        setFirestoreProducts(list);
        setProductsLoaded(true);
      },
      (err) => {
        console.warn('Products snapshot error:', err.message);
        setProductsLoaded(true);
      }
    );
    return unsub;
  }, []);

  // Subscribe to Orders & Admin Secret ONLY when verified Google Admin
  useEffect(() => {
    if (!authReady || !isGoogleAdmin) {
      setOrders([]);
      setOrdersLoaded(true);
      return;
    }

    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubOrders = onSnapshot(
      q,
      (snap) => {
        const list: Order[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            order_id: String(data.order_id || d.id),
            customer_name: String(data.customer_name || ''),
            customer_phone: String(data.customer_phone || ''),
            address: String(data.address || ''),
            delivery_method: (data.delivery_method || 'Kurir Toko') as DeliveryMethod,
            payment_method: (data.payment_method || 'QRIS') as PaymentMethod,
            notes: String(data.notes || ''),
            items: Array.isArray(data.items) ? (data.items as OrderItem[]) : [],
            shipping_fee: Number(data.shipping_fee || 0),
            tax_amount: Number(data.tax_amount || 0),
            total_amount: Number(data.total_amount || 0),
            status: (data.status || 'Menunggu Pembayaran') as OrderStatus,
            proof_of_payment: String(data.proof_of_payment || ''),
            order_date: String(data.order_date || ''),
            source: data.source === 'pos' ? 'pos' : 'online',
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });
        setOrders(list);
        setOrdersLoaded(true);
      },
      (err) => {
        console.warn('Orders snapshot error:', err.message);
        setOrdersLoaded(true);
      }
    );

    // Fetch stored admin password hash once
    getDoc(doc(db, 'store_secrets', 'admin'))
      .then((snap) => {
        if (snap.exists()) {
          setAdminPasswordHash(String(snap.data().admin_password_hash || ''));
        }
      })
      .catch(() => {
        // Default password hash fallback
      });

    return unsubOrders;
  }, [authReady, isGoogleAdmin]);

  // Display demo products only if Firestore hasn't been populated yet
  const usingDemoProducts = productsLoaded && firestoreProducts.length === 0;
  const products = usingDemoProducts ? DEMO_PRODUCTS : firestoreProducts;

  const pendingOrderCount = useMemo(
    () => orders.filter((o) => o.status.includes('Menunggu')).length,
    [orders]
  );

  // Admin auth methods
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

  const signInAdminGoogle = useCallback(async (): Promise<boolean> => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (!res.user.emailVerified) {
        showToast('Email akun Google belum terverifikasi.', 'error');
        return false;
      }
      const isOwner = res.user.email === BOOTSTRAPPED_ADMIN_EMAIL;
      let isListed = false;
      if (!isOwner) {
        try {
          const snap = await getDoc(doc(db, 'admins', res.user.uid));
          isListed = snap.exists();
        } catch {
          isListed = false;
        }
      }
      if (!isOwner && !isListed) {
        showToast(
          `Akun ${res.user.email} bukan admin terdaftar.`,
          'error'
        );
        return false;
      }
      setIsGoogleAdmin(true);
      showToast('Akun Google Admin terhubung', 'success');
      return true;
    } catch (err) {
      console.error('Google sign-in error:', err);
      showToast('Gagal masuk dengan akun Google.', 'error');
      return false;
    }
  }, [showToast]);

  const signOutAdminGoogle = useCallback(async () => {
    await signOut(auth);
    setIsGoogleAdmin(false);
    setAdminUnlocked(false);
    try {
      sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    } catch {
      // ignore
    }
    showToast('Berhasil keluar dari akun admin', 'info');
  }, [showToast]);

  const updateAdminPassword = useCallback(
    async (newPassword: string) => {
      const trimmed = newPassword.trim();
      if (trimmed.length < 4) {
        throw new Error('Password minimal 4 karakter.');
      }
      if (!isGoogleAdmin) {
        throw new Error('Hubungkan akun Google Admin untuk mengubah password database.');
      }
      const newHash = await hashPassword(trimmed);
      try {
        await setDoc(doc(db, 'store_secrets', 'admin'), {
          admin_password_hash: newHash,
          updatedAt: serverTimestamp(),
        });
        setAdminPasswordHash(newHash);
      } catch (err) {
        handleDbError(err, OperationType.WRITE, 'store_secrets/admin');
      }
    },
    [isGoogleAdmin, handleDbError]
  );

  // Cart helpers
  const addToCart = useCallback(
    (product: Product) => {
      if (product.stock <= 0) {
        showToast('Stok produk sedang habis', 'error');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((i) => i.id === product.id);
        if (existing) {
          if (existing.qty >= product.stock) {
            showToast(`Stok ${product.name} hanya tersisa ${product.stock}`, 'info');
            return prev;
          }
          return prev.map((i) =>
            i.id === product.id ? { ...i, qty: i.qty + 1, stock: product.stock } : i
          );
        }
        return [
          ...prev,
          {
            id: product.id,
            name: product.name,
            price: product.price,
            qty: 1,
            image: product.image,
            stock: product.stock,
            badge: product.badge,
          },
        ];
      });
      showToast(`${product.name} masuk keranjang`, 'success');
    },
    [showToast]
  );

  const updateCartQty = useCallback((productId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((i) => i.id !== productId);
      return prev.map((i) => {
        if (i.id !== productId) return i;
        return { ...i, qty: Math.min(qty, i.stock) };
      });
    });
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.qty, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((sum, i) => sum + i.price * i.qty, 0), [cart]);

  // Firestore Mutations
  const saveSettings = useCallback(
    async (next: Partial<StoreSetting>) => {
      if (!isGoogleAdmin) {
        throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu.');
      }
      const merged: StoreSetting = {
        ...settings,
        ...next,
        store_name: String(next.store_name ?? settings.store_name).trim().slice(0, 100) || 'Toko Online',
        tagline: String(next.tagline ?? settings.tagline).slice(0, 240),
        whatsapp: String(next.whatsapp ?? settings.whatsapp).slice(0, 30),
        cs_whatsapp: String(next.cs_whatsapp ?? settings.cs_whatsapp).slice(0, 30),
        address: String(next.address ?? settings.address).slice(0, 300),
        logo_image: String(next.logo_image ?? settings.logo_image).slice(0, 120000),
        banner_image: String(next.banner_image ?? settings.banner_image).slice(0, 260000),
        preloved_note: String(next.preloved_note ?? settings.preloved_note).slice(0, 400),
        categories: Array.from(
          new Set(
            (next.categories ?? settings.categories)
              .map((c) => String(c).trim().slice(0, 40))
              .filter(Boolean)
          )
        ).slice(0, 30),
        qris_note: String(next.qris_note ?? settings.qris_note).slice(0, 300),
        qris_image: String(next.qris_image ?? settings.qris_image).slice(0, 200000),
        bank_name: String(next.bank_name ?? settings.bank_name).slice(0, 60),
        bank_number: String(next.bank_number ?? settings.bank_number).slice(0, 50),
        bank_holder: String(next.bank_holder ?? settings.bank_holder).slice(0, 100),
        catalog_message: String(next.catalog_message ?? settings.catalog_message).slice(0, 600),
        ongkir: Math.max(0, Math.round(Number(next.ongkir ?? settings.ongkir) || 0)),
        ad_video_1: String(next.ad_video_1 ?? settings.ad_video_1).slice(0, 500),
        ad_video_2: String(next.ad_video_2 ?? settings.ad_video_2).slice(0, 500),
        ad_video_3: String(next.ad_video_3 ?? settings.ad_video_3).slice(0, 500),
        is_primary: true,
      };

      const payload = {
        store_name: merged.store_name,
        tagline: merged.tagline,
        whatsapp: merged.whatsapp,
        cs_whatsapp: merged.cs_whatsapp,
        address: merged.address,
        logo_image: merged.logo_image,
        banner_image: merged.banner_image,
        preloved_note: merged.preloved_note,
        categories: merged.categories,
        qris_note: merged.qris_note,
        qris_image: merged.qris_image,
        bank_name: merged.bank_name,
        bank_number: merged.bank_number,
        bank_holder: merged.bank_holder,
        catalog_message: merged.catalog_message,
        ongkir: merged.ongkir,
        ad_video_1: merged.ad_video_1,
        ad_video_2: merged.ad_video_2,
        ad_video_3: merged.ad_video_3,
        is_primary: true,
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'store_settings', 'primary'), payload);
      } catch (err) {
        handleDbError(err, OperationType.WRITE, 'store_settings/primary');
      }
    },
    [isGoogleAdmin, settings, handleDbError]
  );

  const addProduct = useCallback(
    async (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
      if (!isGoogleAdmin) {
        throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu.');
      }
      const id = `prd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const payload = {
        name: input.name.trim().slice(0, 120),
        category: input.category.trim().slice(0, 60),
        price: Math.max(0, Math.round(Number(input.price) || 0)),
        stock: Math.max(0, Math.round(Number(input.stock) || 0)),
        badge: (input.badge || 'Ready').trim().slice(0, 40),
        image: (input.image || '').slice(0, 200000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'products', id), payload);
      } catch (err) {
        handleDbError(err, OperationType.CREATE, `products/${id}`);
      }
    },
    [isGoogleAdmin, handleDbError]
  );

  const updateProduct = useCallback(
    async (id: string, input: Partial<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>>) => {
      if (!isGoogleAdmin) {
        throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu.');
      }
      const existing = firestoreProducts.find((p) => p.id === id);
      if (!existing) throw new Error('Produk tidak ditemukan.');
      const payload = {
        name: (input.name ?? existing.name).trim().slice(0, 120),
        category: (input.category ?? existing.category).trim().slice(0, 60),
        price: Math.max(0, Math.round(Number(input.price ?? existing.price) || 0)),
        stock: Math.max(0, Math.round(Number(input.stock ?? existing.stock) || 0)),
        badge: (input.badge ?? existing.badge).trim().slice(0, 40),
        image: (input.image ?? existing.image).slice(0, 200000),
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'products', id), payload);
      } catch (err) {
        handleDbError(err, OperationType.UPDATE, `products/${id}`);
      }
    },
    [isGoogleAdmin, firestoreProducts, handleDbError]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      if (!isGoogleAdmin) {
        throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu.');
      }
      try {
        await deleteDoc(doc(db, 'products', id));
      } catch (err) {
        handleDbError(err, OperationType.DELETE, `products/${id}`);
      }
    },
    [isGoogleAdmin, handleDbError]
  );

  const seedDemoCatalog = useCallback(async () => {
    if (!isGoogleAdmin) {
      throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu.');
    }
    try {
      const batch = writeBatch(db);
      for (const item of DEMO_PRODUCTS) {
        batch.set(doc(db, 'products', item.id), {
          name: item.name,
          category: item.category,
          price: item.price,
          stock: item.stock,
          badge: item.badge,
          image: item.image,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!hasFirestoreSettings) {
        batch.set(doc(db, 'store_settings', 'primary'), {
          ...DEFAULT_SETTINGS,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Katalog awal (5 produk) berhasil dimuat ke database', 'success');
    } catch (err) {
      handleDbError(err, OperationType.WRITE, 'products/seed');
    }
  }, [isGoogleAdmin, hasFirestoreSettings, handleDbError, showToast]);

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

      const items: OrderItem[] = cart.slice(0, 50).map((item) => ({
        id: item.id,
        name: item.name.slice(0, 120),
        price: Math.round(item.price),
        qty: Math.max(1, Math.round(item.qty)),
        image: item.image.startsWith('data:') ? '' : item.image.slice(0, 300),
      }));

      const orderData: Omit<Order, 'id'> = {
        order_id: orderId,
        customer_name: input.customer_name.trim().slice(0, 120),
        customer_phone: input.customer_phone.trim().slice(0, 30),
        address: input.address.trim().slice(0, 400),
        delivery_method: input.delivery_method,
        payment_method: input.payment_method,
        notes: input.notes.trim().slice(0, 400),
        items,
        shipping_fee: shippingFee,
        tax_amount: 0,
        total_amount: totalAmount,
        status,
        proof_of_payment: (input.proof_of_payment || '').slice(0, 250000),
        order_date: formatLocalDate(),
        source: 'online',
      };

      const firestorePayload = {
        ...orderData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'orders', docId), firestorePayload);
      } catch (err) {
        handleDbError(err, OperationType.CREATE, `orders/${docId}`);
      }

      // Decrement stock for live Firestore products
      if (!usingDemoProducts) {
        await Promise.allSettled(
          cart.map(async (item) => {
            const live = firestoreProducts.find((p) => p.id === item.id);
            if (!live) return;
            const nextStock = Math.max(0, live.stock - item.qty);
            if (nextStock < live.stock) {
              await updateDoc(doc(db, 'products', item.id), {
                stock: nextStock,
                updatedAt: serverTimestamp(),
              });
            }
          })
        );
      }

      const waMessage = buildOrderWaMessage(orderData, settings);

      // Best-effort owner notifications (Wablas + Slack) — never blocks buyer
      fetch('/api/notify-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          ownerPhone: normalizeWaPhone(settings.whatsapp),
          message: waMessage,
        }),
      }).catch(() => {
        // Record silently, never disturb customer
      });

      clearCart();
      return { order: orderData, waMessage };
    },
    [cart, settings, usingDemoProducts, firestoreProducts, clearCart, handleDbError]
  );

  const createPosOrder = useCallback(
    async (
      itemsInput: CartItem[],
      paymentMethod: PaymentMethod,
      customerName = 'Pelanggan Kasir'
    ): Promise<Omit<Order, 'id'>> => {
      if (itemsInput.length === 0) throw new Error('Keranjang kasir masih kosong.');
      if (!isGoogleAdmin) {
        throw new Error('Hubungkan akun Google Admin untuk mencatat transaksi ke database.');
      }

      const orderId = generateOrderId();
      const docId = `${orderId}-${Date.now().toString(36)}`;
      const subtotal = itemsInput.reduce((sum, i) => sum + i.price * i.qty, 0);
      const taxAmount = Math.round(subtotal * 0.1);
      const totalAmount = subtotal + taxAmount;

      const items: OrderItem[] = itemsInput.slice(0, 50).map((item) => ({
        id: item.id,
        name: item.name.slice(0, 120),
        price: Math.round(item.price),
        qty: Math.max(1, Math.round(item.qty)),
        image: item.image.startsWith('data:') ? '' : item.image.slice(0, 300),
      }));

      const orderData: Omit<Order, 'id'> = {
        order_id: orderId,
        customer_name: customerName.trim().slice(0, 120) || 'Pelanggan Kasir',
        customer_phone: '000000',
        address: 'Transaksi Langsung di Toko',
        delivery_method: 'Kasir (POS)',
        payment_method: paymentMethod,
        notes: 'Transaksi Kasir (POS)',
        items,
        shipping_fee: 0,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        status: 'Selesai',
        proof_of_payment: '',
        order_date: formatLocalDate(),
        source: 'pos',
      };

      try {
        await setDoc(doc(db, 'orders', docId), {
          ...orderData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleDbError(err, OperationType.CREATE, `orders/${docId}`);
      }

      if (!usingDemoProducts) {
        await Promise.allSettled(
          itemsInput.map(async (item) => {
            const live = firestoreProducts.find((p) => p.id === item.id);
            if (!live) return;
            const nextStock = Math.max(0, live.stock - item.qty);
            if (nextStock !== live.stock) {
              await updateDoc(doc(db, 'products', item.id), {
                stock: nextStock,
                updatedAt: serverTimestamp(),
              });
            }
          })
        );
      }

      return orderData;
    },
    [isGoogleAdmin, usingDemoProducts, firestoreProducts, handleDbError]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      if (!isGoogleAdmin) {
        throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu.');
      }
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleDbError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [isGoogleAdmin, handleDbError]
  );

  const updateOrderShipping = useCallback(
    async (orderId: string, shippingFee: number, newTotal: number) => {
      if (!isGoogleAdmin) {
        throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu.');
      }
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          shipping_fee: Math.max(0, Math.round(shippingFee)),
          total_amount: Math.max(0, Math.round(newTotal)),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleDbError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [isGoogleAdmin, handleDbError]
  );

  const value: StoreContextValue = {
    settings,
    settingsLoaded,
    hasFirestoreSettings,
    products,
    productsLoaded,
    usingDemoProducts,
    orders,
    ordersLoaded,
    pendingOrderCount,
    appUrl,
    isCatalogOnlyMode,
    user,
    authReady,
    isGoogleAdmin,
    adminUnlocked,
    unlockAdmin,
    lockAdmin,
    signInAdminGoogle,
    signOutAdminGoogle,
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
    deleteProduct,
    seedDemoCatalog,
    createOnlineOrder,
    createPosOrder,
    updateOrderStatus,
    updateOrderShipping,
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
