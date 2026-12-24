import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Lazy shared server-side Gemini client so boot never fails if env var is unset
let _aiClient: GoogleGenAI | null = null;
function getAi(): GoogleGenAI {
  if (!_aiClient) {
    _aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return _aiClient;
}

const app = express();
app.use(express.json({ limit: '15mb' }));

// Ensure uploads directory exists for compressed promotional videos (safe fallback to /tmp)
let uploadsDir = path.resolve(__dirname, 'uploads');
try {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
} catch {
  uploadsDir = path.resolve(os.tmpdir(), 'toko-uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
}
app.use('/uploads', express.static(uploadsDir));

// Public runtime config (never exposes secrets)
app.get('/api/config', (_req: Request, res: Response) => {
  res.json({
    appUrl: process.env.APP_URL || '',
    hasWablas: Boolean(process.env.WABLAS_API_URL && process.env.WABLAS_TOKEN),
    hasSlack: Boolean(process.env.SLACK_WEBHOOK_URL),
  });
});

// Helper: parse base64 image or safe local generated asset
function resolveImageInput(rawImage?: string): { mimeType: string; data: string } | null {
  if (!rawImage || typeof rawImage !== 'string') return null;

  if (rawImage.startsWith('data:image/')) {
    const match = rawImage.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return null;
    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    return { mimeType, data: match[2] };
  }

  // Safely read local generated images under src/assets/images/
  if (rawImage.startsWith('/src/assets/images/')) {
    const safeName = path.basename(rawImage);
    if (!/^[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(safeName)) return null;
    const fullPath = path.resolve(__dirname, 'src', 'assets', 'images', safeName);
    const allowedDir = path.resolve(__dirname, 'src', 'assets', 'images');
    if (!fullPath.startsWith(allowedDir + path.sep) || !fs.existsSync(fullPath)) return null;
    const buf = fs.readFileSync(fullPath);
    const ext = path.extname(safeName).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { mimeType, data: buf.toString('base64') };
  }

  return null;
}

// Helper: safely extract JSON object from model text (handles markdown fences)
function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      try {
        return JSON.parse(fenceMatch[1].trim()) as Record<string, unknown>;
      } catch {
        // continue
      }
    }
    const braceStart = trimmed.indexOf('{');
    const braceEnd = trimmed.lastIndexOf('}');
    if (braceStart !== -1 && braceEnd > braceStart) {
      try {
        return JSON.parse(trimmed.slice(braceStart, braceEnd + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

// Helper: detect HTTP 429 / RESOURCE_EXHAUSTED errors
function isRateLimitError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { status?: number; code?: number; message?: string };
  if (anyErr.status === 429 || anyErr.code === 429) return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted') || msg.includes('rate limit');
}

// Helper: sleep for short retry backoff
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Short-lived in-memory cache (30 min) to avoid burning duplicate API quota calls
interface PriceCacheEntry {
  expiresAt: number;
  payload: Record<string, unknown>;
}
const priceEstimateCache = new Map<string, PriceCacheEntry>();
const PRICE_CACHE_TTL_MS = 30 * 60 * 1000;

function extractCitationSources(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ title: string; url: string }> {
  const seenUrls = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
              seenUrls.add(ann.url);
              sources.push({ title: ann.title || ann.url, url: ann.url });
              if (sources.length >= 3) return sources;
            }
          }
        }
      }
    }
  }
  return sources;
}

const PRICE_JSON_SCHEMA = {
  type: 'object' as const,
  properties: {
    recognized_product: { type: 'string' as const },
    new_price_min: { type: 'number' as const },
    new_price_max: { type: 'number' as const },
    new_suggested_price: { type: 'number' as const },
    used_price_min: { type: 'number' as const },
    used_price_max: { type: 'number' as const },
    used_suggested_price: { type: 'number' as const },
    note: { type: 'string' as const },
  },
  required: [
    'recognized_product',
    'new_price_min',
    'new_price_max',
    'new_suggested_price',
    'used_price_min',
    'used_price_max',
    'used_suggested_price',
    'note',
  ],
};

// 1. AI Price Estimation (Baru & Bekas in one call, with quota-resilient fallback chain)
app.post('/api/ai/estimate-price', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
      return;
    }

    const { image, name, category, badge, forceRefresh } = req.body as {
      image?: string;
      name?: string;
      category?: string;
      badge?: string;
      forceRefresh?: boolean;
    };

    const imageBlock = resolveImageInput(image);
    const safeName = typeof name === 'string' ? name.trim().slice(0, 120) : '';
    const safeCategory = typeof category === 'string' ? category.trim().slice(0, 60) : '';
    const safeBadge = typeof badge === 'string' ? badge.trim().slice(0, 40) : '';

    if (!imageBlock && !safeName) {
      res.status(400).json({ error: 'Harap sediakan foto produk atau nama produk terlebih dahulu.' });
      return;
    }

    // Check cache first (keyed by product details + image hash)
    const imgHash = imageBlock
      ? crypto.createHash('sha256').update(imageBlock.data.slice(0, 4000)).digest('hex').slice(0, 16)
      : 'noimg';
    const cacheKey = `${safeName.toLowerCase()}|${safeCategory.toLowerCase()}|${imgHash}`;
    if (!forceRefresh) {
      const hit = priceEstimateCache.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) {
        res.json({ ...hit.payload, cached: true });
        return;
      }
    }

    const isPrelovedSelected = /preloved|preeloved|bekas/i.test(`${safeBadge} ${safeCategory} ${safeName}`);

    const promptText = [
      'Anda adalah analis harga e-commerce Indonesia (Shopee, Tokopedia, OLX, toko retail).',
      'Identifikasi produk dari foto dan/atau informasi berikut, lalu berikan ESTIMASI HARGA PASAR SEKALIGUS untuk kondisi BARU dan BEKAS/PRELOVED di Indonesia.',
      `Nama produk input: ${safeName || '(lihat foto)'}`,
      `Kategori: ${safeCategory || '(tidak ditentukan)'}`,
      `Kondisi/Badge saat ini: ${safeBadge || 'Ready'}`,
      'Balas HANYA JSON valid (angka bulat Rupiah tanpa titik/Rp) dengan struktur persis ini:',
      '{',
      '  "recognized_product": "nama produk spesifik (Bahasa Indonesia)",',
      '  "new_price_min": 100000,',
      '  "new_price_max": 180000,',
      '  "new_suggested_price": 135000,',
      '  "used_price_min": 55000,',
      '  "used_price_max": 110000,',
      '  "used_suggested_price": 80000,',
      '  "note": "catatan singkat 1-2 kalimat mengenai kondisi pasar barang baru dan bekas"',
      '}',
    ].join('\n');

    const inputParts: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];
    if (imageBlock) {
      inputParts.push({
        type: 'image',
        mime_type: imageBlock.mimeType,
        data: imageBlock.data,
      });
    }
    inputParts.push({ type: 'text', text: promptText });

    let rawText = '';
    let sources: Array<{ title: string; url: string }> = [];
    let usedSearch = false;
    let lastError: unknown = null;

    // Attempt 1: gemini-helium + Google Search grounding (low thinking to save TPM quota)
    try {
      const grounded = await getAi().interactions.create({
        model: 'gemini-helium',
        input: inputParts,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });
      rawText = grounded.output_text || '';
      sources = extractCitationSources(grounded as Parameters<typeof extractCitationSources>[0]);
      usedSearch = true;
    } catch (err) {
      lastError = err;
      console.warn('Grounded price estimate failed, trying direct estimation:', err instanceof Error ? err.message : err);
    }

    // Attempt 2: gemini-helium WITHOUT google_search grounding (avoids Search Grounding 429 quota limit)
    if (!rawText) {
      try {
        if (isRateLimitError(lastError)) await sleep(350);
        const directHelium = await getAi().interactions.create({
          model: 'gemini-helium',
          input: inputParts,
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PRICE_JSON_SCHEMA,
          },
          store: false,
        });
        rawText = directHelium.output_text || '';
        usedSearch = false;
      } catch (err) {
        lastError = err;
        console.warn('Direct gemini-helium estimate failed, trying gemini-3.5-flash-lite:', err instanceof Error ? err.message : err);
      }
    }

    // Attempt 3: gemini-3.5-flash-lite (lowest quota usage / highest free-tier RPM)
    if (!rawText) {
      try {
        if (isRateLimitError(lastError)) await sleep(400);
        const lite = await getAi().interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: inputParts,
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PRICE_JSON_SCHEMA,
          },
          store: false,
        });
        rawText = lite.output_text || '';
        usedSearch = false;
      } catch (err) {
        lastError = err;
        console.error('All AI price estimate attempts failed:', err instanceof Error ? err.message : err);
      }
    }

    if (!rawText) {
      if (isRateLimitError(lastError)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Kuota Gemini API saat ini sudah mencapai batas (Error 429). Tunggu beberapa saat lalu coba lagi, atau pilih API key berbayar di panel Settings > Secrets untuk kuota lebih besar.',
        });
        return;
      }
      const msg = lastError instanceof Error ? lastError.message : 'Terjadi kesalahan saat menganalisis harga.';
      res.status(502).json({ error: msg });
      return;
    }

    const parsed = parseJsonObject(rawText);
    if (!parsed) {
      res.status(502).json({
        error: 'Gagal membaca hasil analisis harga dari AI. Silakan coba lagi.',
      });
      return;
    }

    const toPosInt = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    };

    const newMin = toPosInt(parsed.new_price_min ?? parsed.price_min);
    const newMax = Math.max(toPosInt(parsed.new_price_max ?? parsed.price_max), newMin);
    const newSuggested = toPosInt(parsed.new_suggested_price ?? parsed.suggested_price) || Math.round((newMin + newMax) / 2);

    const usedMin = toPosInt(parsed.used_price_min) || Math.round(newMin * 0.55);
    const usedMax = Math.max(toPosInt(parsed.used_price_max) || Math.round(newMax * 0.65), usedMin);
    const usedSuggested = toPosInt(parsed.used_suggested_price) || Math.round((usedMin + usedMax) / 2);

    const payload = {
      recognized_product: String(parsed.recognized_product || safeName || 'Produk'),
      price_min: isPrelovedSelected ? usedMin : newMin,
      price_max: isPrelovedSelected ? usedMax : newMax,
      suggested_price: isPrelovedSelected ? usedSuggested : newSuggested,
      new_price_min: newMin,
      new_price_max: newMax,
      new_suggested_price: newSuggested,
      used_price_min: usedMin,
      used_price_max: usedMax,
      used_suggested_price: usedSuggested,
      note: String(
        parsed.note ||
          (usedSearch
            ? 'Harga disesuaikan berdasarkan referensi pasar online Indonesia.'
            : 'Estimasi berdasarkan pengetahuan pasar AI (pencarian web langsung sedang dibatasi kuota).')
      ),
      sources,
      used_search: usedSearch,
    };

    // Save to short-lived cache
    priceEstimateCache.set(cacheKey, {
      expiresAt: Date.now() + PRICE_CACHE_TTL_MS,
      payload,
    });
    if (priceEstimateCache.size > 100) {
      const oldestKey = priceEstimateCache.keys().next().value;
      if (oldestKey) priceEstimateCache.delete(oldestKey);
    }

    res.json(payload);
  } catch (err) {
    console.error('AI estimate-price error:', err);
    if (isRateLimitError(err)) {
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error:
          'Kuota Gemini API saat ini sudah mencapai batas (Error 429). Tunggu beberapa saat lalu coba lagi, atau pilih API key berbayar di panel Settings > Secrets.',
      });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menganalisis harga.';
    res.status(500).json({ error: msg });
  }
});

// 2. AI Category Suggestions from store description (with flash-lite fallback)
app.post('/api/ai/suggest-categories', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
      return;
    }

    const { store_name, tagline, existing_categories } = req.body as {
      store_name?: string;
      tagline?: string;
      existing_categories?: string[];
    };

    const safeName = typeof store_name === 'string' ? store_name.trim().slice(0, 100) : '';
    const safeTagline = typeof tagline === 'string' ? tagline.trim().slice(0, 240) : '';
    const existingList = Array.isArray(existing_categories)
      ? existing_categories.map((c) => String(c).trim()).filter(Boolean).slice(0, 30)
      : [];

    if (!safeName && !safeTagline) {
      res.status(400).json({ error: 'Isi nama toko atau deskripsi toko terlebih dahulu.' });
      return;
    }

    const promptText = [
      'Sarankan 6 sampai 8 kategori produk yang relevan, singkat (1-2 kata), dan umum dipakai di toko online Indonesia.',
      `Nama toko: ${safeName || '-'}`,
      `Deskripsi/tagline: ${safeTagline || '-'}`,
      `Kategori yang sudah ada (hindari duplikasi persis): ${existingList.join(', ') || 'belum ada'}`,
    ].join('\n');

    const schema = {
      type: 'object' as const,
      properties: {
        categories: {
          type: 'array' as const,
          items: { type: 'string' as const },
          description: 'Daftar nama kategori produk singkat dalam Bahasa Indonesia.',
        },
      },
      required: ['categories'],
    };

    let jsonText = '';
    let lastError: unknown = null;
    for (const model of ['gemini-3.5-flash-lite', 'gemini-helium'] as const) {
      try {
        const interaction = await getAi().interactions.create({
          model,
          store: false,
          input: promptText,
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
        });
        jsonText = interaction.output_text?.trim() || '';
        if (jsonText) break;
      } catch (err) {
        lastError = err;
        if (!isRateLimitError(err)) break;
        await sleep(300);
      }
    }

    if (!jsonText) {
      if (isRateLimitError(lastError)) {
        res.status(429).json({
          error:
            'Kuota Gemini API saat ini sudah mencapai batas (Error 429). Coba lagi beberapa saat atau atur API key berbayar di Settings > Secrets.',
        });
        return;
      }
      throw lastError || new Error('Gagal membuat saran kategori.');
    }

    const data = JSON.parse(jsonText) as { categories?: unknown[] };
    const categories = Array.isArray(data.categories)
      ? Array.from(
          new Set(
            data.categories
              .map((item) => String(item).trim().slice(0, 40))
              .filter(Boolean)
          )
        ).slice(0, 10)
      : [];

    res.json({ categories });
  } catch (err) {
    console.error('AI suggest-categories error:', err);
    const msg = err instanceof Error ? err.message : 'Gagal membuat saran kategori.';
    res.status(500).json({ error: msg });
  }
});

// 3. Order Notifications (Wablas WhatsApp + Slack Webhook — best-effort, never blocks checkout)
app.post('/api/notify-order', async (req: Request, res: Response) => {
  const { message, ownerPhone, orderId } = req.body as {
    message?: string;
    ownerPhone?: string;
    orderId?: string;
  };

  if (!message || typeof message !== 'string') {
    res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    return;
  }

  const trimmedMessage = message.slice(0, 3500);
  const results: { wablas: string; slack: string } = {
    wablas: 'skipped',
    slack: 'skipped',
  };

  // Wablas WhatsApp API
  const wablasUrl = process.env.WABLAS_API_URL;
  const wablasToken = process.env.WABLAS_TOKEN;
  const cleanPhone = typeof ownerPhone === 'string' ? ownerPhone.replace(/[^0-9]/g, '') : '';

  if (wablasUrl && wablasToken && cleanPhone) {
    try {
      const normalizedPhone = cleanPhone.startsWith('0') ? `62${cleanPhone.slice(1)}` : cleanPhone;
      const endpoint = wablasUrl.endsWith('/api/send-message')
        ? wablasUrl
        : `${wablasUrl.replace(/\/$/, '')}/api/send-message`;
      const wablasRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: wablasToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: normalizedPhone,
          message: trimmedMessage,
        }),
      });
      results.wablas = wablasRes.ok ? 'sent' : `failed_${wablasRes.status}`;
    } catch (err) {
      console.error('Wablas notification error:', err);
      results.wablas = 'error';
    }
  }

  // Slack Incoming Webhook
  const slackUrl = process.env.SLACK_WEBHOOK_URL;
  if (slackUrl) {
    try {
      const slackRes = await fetch(slackUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `*Pesanan Baru ${orderId ? `(${String(orderId).slice(0, 20)})` : ''}*\n${trimmedMessage}`,
        }),
      });
      results.slack = slackRes.ok ? 'sent' : `failed_${slackRes.status}`;
    } catch (err) {
      console.error('Slack notification error:', err);
      results.slack = 'error';
    }
  }

  res.json({ ok: true, results });
});

// 4. Upload compressed promotional video (max ~10MB)
app.post('/api/upload-video', async (req: Request, res: Response) => {
  try {
    const { dataUrl } = req.body as { dataUrl?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Data video tidak ditemukan.' });
      return;
    }

    const match = dataUrl.match(/^data:(video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Format video tidak didukung. Gunakan MP4 atau WebM.' });
      return;
    }

    const mimeType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.byteLength > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Ukuran video maksimal 10 MB setelah kompresi.' });
      return;
    }

    const ext = mimeType === 'video/webm' ? '.webm' : mimeType === 'video/quicktime' ? '.mov' : '.mp4';
    const fileName = `ad_${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(uploadsDir, fileName);
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.json({
      url: `/uploads/${fileName}`,
      size: buffer.byteLength,
    });
  } catch (err) {
    console.error('Upload video error:', err);
    res.status(500).json({ error: 'Gagal menyimpan video iklan.' });
  }
});

// Mount Vite middleware in dev or static dist in production
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.resolve(distDir, 'index.html');
    const baseHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf-8') : '';
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const origin = host ? `${proto}://${host}` : (process.env.APP_URL || '').replace(/\/$/, '');
      const safePageUrl = `${origin}${req.originalUrl || '/'}`;
      const absOgImage = `${origin}/src/assets/images/hero_toko_banner_1798032564627.jpg`;
      if (baseHtml) {
        const safeUrl = safePageUrl.replace(/"/g, '&quot;');
        const safeImg = absOgImage.replace(/"/g, '&quot;');
        const html = baseHtml
          .replace(
            '<meta property="og:image" content="/src/assets/images/hero_toko_banner_1798032564627.jpg" />',
            `<meta property="og:url" content="${safeUrl}" />\n    <meta property="og:image" content="${safeImg}" />`
          );
        res.type('html').send(html);
      } else {
        res.sendFile(indexHtmlPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Toko Online & POS server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
