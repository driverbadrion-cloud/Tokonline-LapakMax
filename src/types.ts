export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  original_price?: number;
  stock: number;
  badge: string;
  description?: string;
  variants?: string[];
  image: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  image: string;
  variant?: string;
}

export type OrderStatus =
  | 'Menunggu Pembayaran'
  | 'Sudah Dibayar (Verifikasi)'
  | 'Diproses'
  | 'Dikirim'
  | 'Selesai';

export type DeliveryMethod =
  | 'Kurir Toko'
  | 'Ambil Sendiri'
  | 'Ojek Online'
  | 'Luar Kota'
  | 'Kasir (POS)';

export type PaymentMethod = 'QRIS' | 'Transfer Bank' | 'COD/Cash';

export interface Order {
  id: string;
  order_id: string;
  customer_name: string;
  customer_phone: string;
  address: string;
  delivery_method: DeliveryMethod;
  payment_method: PaymentMethod;
  notes: string;
  items: OrderItem[];
  shipping_fee: number;
  tax_amount: number;
  total_amount: number;
  cash_received?: number;
  change_amount?: number;
  status: OrderStatus;
  proof_of_payment: string;
  order_date: string;
  source: 'online' | 'pos';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTracking {
  order_id: string;
  status: OrderStatus;
  delivery_method: DeliveryMethod;
  shipping_fee: number;
  total_amount: number;
  order_date: string;
  item_count: number;
  updatedAt?: unknown;
}

export interface StoreSetting {
  store_name: string;
  tagline: string;
  whatsapp: string;
  cs_whatsapp: string;
  address: string;
  logo_image: string;
  banner_image: string;
  preloved_note: string;
  categories: string[];
  qris_note: string;
  qris_image: string;
  bank_name: string;
  bank_number: string;
  bank_holder: string;
  catalog_message: string;
  ongkir: number;
  ad_video_1: string;
  ad_video_2: string;
  ad_video_3: string;
  public_url?: string;
  is_primary: boolean;
  updatedAt?: unknown;
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  image: string;
  stock: number;
  badge?: string;
  variant?: string;
  cartKey?: string;
}

export type AppTab = 'toko' | 'pos' | 'produk' | 'pesanan' | 'pengaturan' | 'speed';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface AiPriceEstimate {
  recognized_product: string;
  price_min: number;
  price_max: number;
  suggested_price: number;
  new_price_min: number;
  new_price_max: number;
  new_suggested_price: number;
  used_price_min: number;
  used_price_max: number;
  used_suggested_price: number;
  note: string;
  sources: Array<{ title: string; url: string }>;
  used_search?: boolean;
  cached?: boolean;
}

// Validation limits synced verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  PRODUCT_NAME_MAX: 120,
  PRODUCT_CATEGORY_MAX: 60,
  PRODUCT_BADGE_MAX: 40,
  PRODUCT_DESCRIPTION_MAX: 1000,
  PRODUCT_VARIANTS_MAX: 20,
  PRODUCT_IMAGE_MAX: 200000,
  ORDER_NAME_MAX: 120,
  ORDER_PHONE_MAX: 30,
  ORDER_ADDRESS_MAX: 400,
  ORDER_NOTES_MAX: 400,
  ORDER_PROOF_MAX: 250000,
  ORDER_ITEMS_MAX: 50,
  STORE_NAME_MAX: 100,
  STORE_TAGLINE_MAX: 240,
  STORE_ADDRESS_MAX: 300,
  STORE_PRELOVED_MAX: 400,
  STORE_LOGO_MAX: 120000,
  STORE_BANNER_MAX: 260000,
  STORE_QRIS_IMAGE_MAX: 200000,
  STORE_CATEGORIES_MAX: 30,
  STORE_PUBLIC_URL_MAX: 300,
  ORDER_ID_PATTERN: /^ORD-[0-9]{6}$/,
} as const;

export const BADGE_OPTIONS = [
  'Ready',
  'Preeloved (Bekas)',
  'Terlaris',
  'Promo',
  'Baru',
  'Barang Impor',
] as const;

export const ORDER_STATUS_LIST: OrderStatus[] = [
  'Menunggu Pembayaran',
  'Sudah Dibayar (Verifikasi)',
  'Diproses',
  'Dikirim',
  'Selesai',
];

export const DELIVERY_OPTIONS: Exclude<DeliveryMethod, 'Kasir (POS)'>[] = [
  'Kurir Toko',
  'Ambil Sendiri',
  'Ojek Online',
  'Luar Kota',
];
