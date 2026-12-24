import { Order, Product, StoreSetting } from '../types';

export function formatRp(value: number): string {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  return `Rp ${num.toLocaleString('id-ID')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeWaPhone(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildWaLink(phone: string, text: string): string {
  const normalized = normalizeWaPhone(phone);
  const encoded = encodeURIComponent(text);
  if (!normalized) return `https://wa.me/?text=${encoded}`;
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function generateOrderId(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `ORD-${num}`;
}

export function formatLocalDate(date = new Date()): string {
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isPrelovedText(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('preloved') ||
    lower.includes('preeloved') ||
    lower.includes('bekas')
  );
}

export function isPrelovedProduct(product: Pick<Product, 'name' | 'category' | 'badge'>): boolean {
  return isPrelovedText(`${product.name} ${product.category} ${product.badge}`);
}

export function isImportProduct(product: Pick<Product, 'name' | 'category' | 'badge'>): boolean {
  const lower = `${product.name} ${product.category} ${product.badge}`.toLowerCase();
  return lower.includes('impor') || lower.includes('import');
}

export function getPublicCatalogUrl(baseAppUrl: string, savedPublicUrl?: string): string {
  const custom = String(savedPublicUrl || '').trim().replace(/\/$/, '');
  if (custom && (custom.startsWith('https://') || custom.startsWith('http://'))) {
    // Respect exact saved URL if it already includes /?katalog=1 or /katalog
    if (custom.includes('katalog=1') || custom.endsWith('/katalog')) {
      return custom;
    }
    return `${custom}/?katalog=1`;
  }
  const rawOrigin =
    baseAppUrl && baseAppUrl.startsWith('http')
      ? baseAppUrl.replace(/\/$/, '')
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  // Never share private editor preview URL (ais-dev-); rewrite to public shared URL (ais-pre-)
  const publicOrigin = rawOrigin.replace('://ais-dev-', '://ais-pre-');
  return `${publicOrigin}/?katalog=1`;
}

export function getCartItemKey(productId: string, variant?: string): string {
  return variant ? `${productId}::${variant}` : productId;
}

export function calcDiscountPercent(price: number, originalPrice?: number): number {
  const orig = Number(originalPrice || 0);
  const curr = Number(price || 0);
  if (!orig || orig <= curr || curr < 0) return 0;
  return Math.round(((orig - curr) / orig) * 100);
}

export function calcSavingsAmount(price: number, originalPrice?: number): number {
  const orig = Number(originalPrice || 0);
  const curr = Number(price || 0);
  if (!orig || orig <= curr) return 0;
  return Math.round(orig - curr);
}

export function generateRandomPassword(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  for (let i = 0; i < length; i++) {
    result += chars[values[i] % chars.length];
  }
  return result;
}

export function buildOrderWaMessage(order: Omit<Order, 'id'>, settings: StoreSetting): string {
  const lines: string[] = [
    `*PESANAN BARU - ${settings.store_name}*`,
    `ID Pesanan: *${order.order_id}*`,
    `Tanggal: ${order.order_date}`,
    '',
    '*Data Pembeli:*',
    `Nama: ${order.customer_name}`,
    `No WA/HP: ${order.customer_phone}`,
    `Pengiriman: ${order.delivery_method}`,
    `Alamat: ${order.address || '-'}`,
    '',
    '*Metode Pembayaran:*',
    `Pilihan: ${order.payment_method}`,
  ];

  if (order.payment_method === 'Transfer Bank' && settings.bank_name) {
    lines.push(`Rekening: ${settings.bank_name} - ${settings.bank_number} a.n. ${settings.bank_holder}`);
  } else if (order.payment_method === 'QRIS' && settings.qris_note) {
    lines.push(`Info QRIS: ${settings.qris_note}`);
  }

  lines.push(
    `Status Bukti Bayar: ${order.proof_of_payment ? 'Sudah diunggah' : 'Belum diunggah'}`,
    `Status Pesanan: ${order.status}`
  );

  if (order.notes) {
    lines.push(`Catatan: ${order.notes}`);
  }

  lines.push('', '*Rincian Barang:*');
  order.items.forEach((item, idx) => {
    const varLabel = item.variant ? ` [${item.variant}]` : '';
    lines.push(
      `${idx + 1}. ${item.name}${varLabel} (${item.qty} x ${formatRp(item.price)}) = ${formatRp(item.qty * item.price)}`
    );
  });

  const subtotal = order.items.reduce((acc, i) => acc + i.price * i.qty, 0);
  lines.push(
    '',
    `Subtotal: ${formatRp(subtotal)}`,
    `Ongkir: ${order.delivery_method === 'Luar Kota' ? 'Konfirmasi Admin' : formatRp(order.shipping_fee)}`,
    `*Total Bayar: ${formatRp(order.total_amount)}*`
  );

  return lines.join('\n');
}

export function hasValidCustomerWa(phone?: string): boolean {
  const normalized = normalizeWaPhone(phone || '');
  return normalized.length >= 8 && normalized !== '000000';
}

export function buildPosReceiptWaMessage(
  order: Omit<Order, 'id'>,
  settings: StoreSetting
): string {
  const subtotal = order.items.reduce((acc, i) => acc + i.price * i.qty, 0);
  const lines: string[] = [
    `*STRUK DIGITAL - ${settings.store_name}*`,
  ];
  if (settings.address) lines.push(settings.address);
  if (settings.whatsapp) lines.push(`WA Toko: ${settings.whatsapp}`);
  lines.push(
    '------------------------------',
    `No. Nota: *${order.order_id}*`,
    `Tanggal: ${order.order_date}`,
    `Pelanggan: ${order.customer_name}`,
    `Pembayaran: ${order.payment_method}`,
    '------------------------------',
    '*Rincian Item:*'
  );
  order.items.forEach((item, idx) => {
    const varLabel = item.variant ? ` [${item.variant}]` : '';
    lines.push(
      `${idx + 1}. ${item.name}${varLabel}\n   ${item.qty} x ${formatRp(item.price)} = ${formatRp(item.qty * item.price)}`
    );
  });
  lines.push(
    '------------------------------',
    `Subtotal: ${formatRp(subtotal)}`
  );
  if (order.shipping_fee > 0) {
    lines.push(`Ongkir: ${formatRp(order.shipping_fee)}`);
  }
  if (order.tax_amount > 0) {
    lines.push(`PPN (10%): ${formatRp(order.tax_amount)}`);
  }
  lines.push(`*TOTAL: ${formatRp(order.total_amount)}*`);
  if (order.payment_method === 'COD/Cash' && (order.cash_received || 0) > 0) {
    lines.push(
      `Tunai Diterima: ${formatRp(order.cash_received || 0)}`,
      `Kembalian: ${formatRp(order.change_amount || 0)}`
    );
  }
  lines.push(
    '------------------------------',
    'Terima kasih sudah berbelanja!'
  );
  return lines.join('\n');
}

export function buildPosReceiptWaUrl(
  order: Omit<Order, 'id'>,
  settings: StoreSetting,
  overridePhone?: string
): string {
  const rawPhone = overridePhone !== undefined ? overridePhone : order.customer_phone;
  const normalizedPhone = hasValidCustomerWa(rawPhone) ? normalizeWaPhone(rawPhone) : '';
  const text = buildPosReceiptWaMessage(order, settings);
  return normalizedPhone
    ? `https://api.whatsapp.com/send?phone=${normalizedPhone}&text=${encodeURIComponent(text)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export function extractYouTubeEmbedUrl(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  const shortMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/);
  if (shortMatch) return `https://www.youtube.com/embed/${shortMatch[1]}`;
  const watchMatch = trimmed.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
  if (watchMatch) return `https://www.youtube.com/embed/${watchMatch[1]}`;
  const shortsMatch = trimmed.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/);
  if (shortsMatch) return `https://www.youtube.com/embed/${shortsMatch[1]}`;
  return null;
}

export function isValidImageSrc(src: string | undefined | null): boolean {
  if (!src) return false;
  return (
    src.startsWith('data:image/') ||
    src.startsWith('https://') ||
    src.startsWith('http://') ||
    src.startsWith('/')
  );
}

/**
 * Converts common share links (e.g. Google Drive view/open URLs) into direct
 * image URLs so owners can host unlimited catalog photos with zero DB/AI quota.
 */
export function normalizeDirectImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch) {
    return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
  }
  const driveOpenMatch = trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveOpenMatch) {
    return `https://lh3.googleusercontent.com/d/${driveOpenMatch[1]}`;
  }
  const driveUcMatch = trimmed.match(/drive\.google\.com\/uc\?(?:export=view&)?id=([a-zA-Z0-9_-]+)/);
  if (driveUcMatch) {
    return `https://lh3.googleusercontent.com/d/${driveUcMatch[1]}`;
  }
  return trimmed;
}
