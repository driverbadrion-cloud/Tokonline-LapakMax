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
  public_url: '',
  is_primary: true,
};

export const DEMO_PRODUCTS: Product[] = [
  {
    id: 'demo-tote-kanvas',
    name: 'Tote Bag Kanvas Kulit Natural',
    category: 'Fashion',
    price: 185000,
    original_price: 229000,
    stock: 14,
    badge: 'Terlaris',
    description:
      'Tote bag kanvas tebal dengan aksen tali kulit sintetis premium. Muat laptop 14 inci, buku, dan tumbler. Jahitan ganda rapi dan tahan lama untuk kerja maupun kuliah.',
    variants: ['Natural Cream', 'Hitam', 'Olive'],
    image: '/src/assets/images/prod_tas_tote_1798032564041.jpg',
  },
  {
    id: 'demo-tumbler-sky',
    name: 'Tumbler Insulated Stainless 600ml Sky',
    category: 'Aksesoris',
    price: 129000,
    original_price: 0,
    stock: 22,
    badge: 'Ready',
    description:
      'Botol minum stainless steel 304 double-wall yang menjaga minuman dingin hingga 12 jam dan panas hingga 8 jam. Tutup anti bocor dengan pegangan praktis.',
    variants: ['Sky Blue', 'Putih Matte', 'Hitam'],
    image: '/src/assets/images/prod_botol_tumbler_1798032563876.jpg',
  },
  {
    id: 'demo-jaket-denim',
    name: 'Jaket Denim Vintage Preloved Grade A',
    category: 'Preloved',
    price: 145000,
    original_price: 280000,
    stock: 3,
    badge: 'Preeloved (Bekas)',
    description:
      'Jaket denim vintage original kondisi 95% mulus terawat, warna washed biru klasik, kancing lengkap tanpa sobek. Sudah dicuci bersih dan siap pakai.',
    variants: ['Size M', 'Size L'],
    image: '/src/assets/images/prod_jaket_preloved_1798032564637.jpg',
  },
  {
    id: 'demo-parfum-impor',
    name: 'Eau De Parfum Minimalist Impor 50ml',
    category: 'Barang Impor',
    price: 265000,
    original_price: 0,
    stock: 2,
    badge: 'Barang Impor',
    description:
      'Parfum unisex impor beraroma segar citrus, white tea, dan musk lembut. Ketahanan aroma 6-8 jam cocok untuk aktivitas harian maupun acara spesial.',
    variants: ['Fresh Citrus 50ml', 'Woody Musk 50ml'],
    image: '/src/assets/images/prod_parfum_impor_1798032564548.jpg',
  },
  {
    id: 'demo-kopi-gayo',
    name: 'Kopi Arabika Gayo Roast 250g',
    category: 'Kuliner',
    price: 78000,
    original_price: 95000,
    stock: 19,
    badge: 'Promo',
    description:
      'Biji kopi Arabika asli dataran tinggi Aceh Gayo medium roast. Catatan rasa cokelat gelap, karamel, dan rempah ringan. Dikemas dalam pouch one-way valve.',
    variants: ['Biji Utuh', 'Giling Halus', 'Giling Sedang'],
    image: '/src/assets/images/prod_kopi_kemasan_1798032563923.jpg',
  },
];

export const DEFAULT_ADMIN_PASSWORD = 'admin123';
