import type { Adapter, Listing, SearchConfig } from '../types';
import { extractSizes, normalizeSize } from '../sizes';

const BASE = 'https://api.ebay.com';
const MARKETPLACE = process.env.EBAY_MARKETPLACE || 'EBAY_US';
const CATEGORY = { womens: '15724', mens: '1059' } as const; // Clothing, Shoes & Accessories

let cached: { token: string; exp: number } | null = null;

async function getToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const id = process.env.EBAY_CLIENT_ID;
  const secret = process.env.EBAY_CLIENT_SECRET;
  if (!id || !secret) throw new Error('EBAY_CLIENT_ID / EBAY_CLIENT_SECRET not set');

  const res = await fetch(`${BASE}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'),
    },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
  });
  if (!res.ok) throw new Error(`eBay token ${res.status}`);
  const j = await res.json();
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'X-EBAY-C-MARKETPLACE-ID': MARKETPLACE,
});

const stripHtml = (h: string) =>
  h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export const ebay: Adapter = {
  source: 'ebay',

  async search(cfg: SearchConfig): Promise<Listing[]> {
    const token = await getToken();
    const out: Listing[] = [];

    for (const kw of cfg.keywords) {
      // eBay supports "-word" exclusions in q; we re-check locally anyway.
      const q = [kw, ...(cfg.excludeWords ?? []).map((w) => `-${w.replace(/\s+/g, '')}`)].join(' ');
      const params = new URLSearchParams({ q, sort: 'newlyListed', limit: '50' });
      if (cfg.department) params.set('category_ids', CATEGORY[cfg.department]);

      const filters = [`priceCurrency:${cfg.currency}`];
      if (cfg.maxPrice != null || cfg.minPrice != null) {
        filters.push(`price:[${cfg.minPrice ?? ''}..${cfg.maxPrice ?? ''}]`);
      }
      params.set('filter', filters.join(','));

      const res = await fetch(`${BASE}/buy/browse/v1/item_summary/search?${params}`, { headers: headers(token) });
      if (!res.ok) throw new Error(`eBay search ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const j = await res.json();

      for (const i of j.itemSummaries ?? []) {
        out.push({
          id: `ebay:${i.itemId}`,
          source: 'ebay',
          externalId: i.itemId,
          url: i.itemWebUrl,
          title: i.title,
          description: null,
          price: Number(i.price?.value ?? 0),
          currency: i.price?.currency ?? cfg.currency,
          sizeRaw: null,
          sizes: extractSizes(i.title),
          brand: null,
          condition: i.condition ?? null,
          images: [i.image?.imageUrl, ...(i.additionalImages ?? []).map((a: any) => a.imageUrl)].filter(Boolean),
          seller: i.seller?.username ?? null,
          postedAt: i.itemCreationDate ?? null,
        });
      }
    }
    return out;
  },

  async hydrate(l: Listing): Promise<Listing> {
    const token = await getToken();
    const res = await fetch(`${BASE}/buy/browse/v1/item/${encodeURIComponent(l.externalId)}`, { headers: headers(token) });
    if (!res.ok) throw new Error(`eBay item ${res.status}`);
    const j = await res.json();

    const aspects: { name: string; value: string }[] = j.localizedAspects ?? [];
    const sizeRaw = aspects.find((a) => /^size$/i.test(a.name))?.value ?? null;
    const brand = aspects.find((a) => /^brand$/i.test(a.name))?.value ?? j.brand ?? null;
    const description = stripHtml([j.shortDescription, j.description].filter(Boolean).join(' '));

    let sizes = l.sizes;
    if (sizeRaw) {
      const fromAspect = normalizeSize(sizeRaw);
      sizes = fromAspect.length ? fromAspect : extractSizes(sizeRaw).length ? extractSizes(sizeRaw) : l.sizes;
    }
    return { ...l, description, sizeRaw, sizes, brand };
  },
};
