import { Product, StoreSetting } from '../types';

export const DEFAULT_PRELOVED_NOTE =
  'Barang Preloved/Bekas pilihan kondisi terawat. Detail minus & foto asli bisa ditanyakan langsung lewat CS WhatsApp.';

export const DEFAULT_SETTINGS: StoreSetting = {
  store_name: 'Nusantara Mart',
  tagline: 'Pilihan produk harian, preloved terkurasi, dan barang impor siap kirim.',
  whatsapp: '6281234567890',
  cs_whatsapp: '6281234567890',
  address: 'Jl. Melati No. 18, Bandung, Jawa Barat',
  logo_image: '',
  banner_image: '/src/assets/images/hero_toko_banner_1798032564627.jpg',
  preloved_note: DEFAULT_PRELOVED_NOTE,
  categories: ['Fashion', 'Aksesoris', 'Preloved', 'Barang Impor', 'Kuliner'],
  qris_note: 'Scan QRIS di atas dengan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking. Lalu unggah bukti bayar.',
  qris_image: '',
  bank_name: 'BCA',
  bank_number: '1234567890',
  bank_holder: 'Toko Nusantara Mart',
  catalog_message: 'Cek katalog lengkap terbaru kami! Pesan mudah & cepat langsung via WhatsApp:',
  ongkir: 10000,
  ad_video_1: '',
  ad_video_2: '',
  ad_video_3: '',
  is_primary: true,
};

export const DEMO_PRODUCTS: Product[] = [
  {
    id: 'demo-tote-kanvas',
    name: 'Tote Bag Kanvas Kulit Natural',
    category: 'Fashion',
    price: 185000,
    stock: 14,
    badge: 'Terlaris',
    image: '/src/assets/images/prod_tas_tote_1798032564041.jpg',
  },
  {
    id: 'demo-tumbler-sky',
    name: 'Tumbler Insulated Stainless 600ml Sky',
    category: 'Aksesoris',
    price: 129000,
    stock: 22,
    badge: 'Ready',
    image: '/src/assets/images/prod_botol_tumbler_1798032563876.jpg',
  },
  {
    id: 'demo-jaket-denim',
    name: 'Jaket Denim Vintage Preloved Grade A',
    category: 'Preloved',
    price: 145000,
    stock: 3,
    badge: 'Preeloved (Bekas)',
    image: '/src/assets/images/prod_jaket_preloved_1798032564637.jpg',
  },
  {
    id: 'demo-parfum-impor',
    name: 'Eau De Parfum Minimalist Impor 50ml',
    category: 'Barang Impor',
    price: 265000,
    stock: 8,
    badge: 'Barang Impor',
    image: '/src/assets/images/prod_parfum_impor_1798032564548.jpg',
  },
  {
    id: 'demo-kopi-gayo',
    name: 'Kopi Arabika Gayo Roast 250g',
    category: 'Kuliner',
    price: 78000,
    stock: 19,
    badge: 'Promo',
    image: '/src/assets/images/prod_kopi_kemasan_1798032563923.jpg',
  },
];

export const DEFAULT_ADMIN_PASSWORD = 'admin123';
