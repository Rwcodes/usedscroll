import type { Adapter, Listing, SearchConfig } from '../types';
import { extractSizes, normalizeSize } from '../sizes';

/**
 * Fake source for developing the feed before real API keys arrive.
 * It mirrors how the real adapters behave:
 *  - search() returns titles/prices only, with no description
 *  - hydrate() reveals the description and exact size
 * so exclude-words and size filters get exercised for real.
 * Remove 'mock' from a search's `sources` once eBay is live.
 */

const BRANDS = ['Vintage', 'Zara', 'Mango', 'No brand', 'Unbranded', 'H&M', 'Topshop'];
const MATERIALS = ['Mongolian lamb', 'rabbit fur', 'faux fur', 'shearling', 'teddy', 'mink'];
const COLORS = ['black', 'cream', 'leopard print', 'brown', 'grey', 'pink'];
const SIZE_TAGS = ['XS', 'S', 'M', 'L', 'XL', 'S/M', 'Small', 'Medium', ''];
const CONDITIONS = ['New with tags', 'Excellent used', 'Good used', 'Fair'];

// Deterministic PRNG so a given id always has the same description.
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];

function build(externalId: string, keyword: string, currency: string): Listing {
  const r = rng(externalId);
  const sizeTag = pick(r, SIZE_TAGS);
  const title = [
    pick(r, BRANDS),
    pick(r, COLORS),
    keyword,
    sizeTag && `size ${sizeTag}`,
  ].filter(Boolean).join(' ');

  // Spread over the last 3 hours so the feed has a believable ordering.
  const postedAt = new Date(Date.now() - Math.floor(r() * 3 * 3600_000)).toISOString();

  return {
    id: `mock:${externalId}`,
    source: 'mock',
    externalId,
    url: `https://example.com/listing/${externalId}`,
    title,
    description: null, // revealed by hydrate(), like the real adapters
    // Skewed low so a maxPrice filter still leaves a browsable feed.
    price: Math.round((15 + r() * r() * 150) * 100) / 100,
    currency,
    sizeRaw: null,
    sizes: extractSizes(title),
    brand: null,
    condition: pick(r, CONDITIONS),
    images: [`https://picsum.photos/seed/${externalId}/600/800`],
    seller: `seller_${externalId.slice(0, 4)}`,
    postedAt,
  };
}

export const mock: Adapter = {
  source: 'mock',

  async search(cfg: SearchConfig): Promise<Listing[]> {
    // A new batch each run, bucketed per 15 min so repeat runs inside a
    // window return the same items and exercise the dedupe path.
    const bucket = Math.floor(Date.now() / (15 * 60_000));
    const out: Listing[] = [];
    for (const kw of cfg.keywords) {
      const slug = kw.replace(/\s+/g, '-').toLowerCase();
      for (let i = 0; i < 24; i++) out.push(build(`${bucket}-${slug}-${i}`, kw, cfg.currency));
    }
    return out;
  },

  async hydrate(l: Listing): Promise<Listing> {
    const r = rng(`${l.externalId}:detail`);
    const material = pick(r, MATERIALS);
    // ~1 in 3 mention acrylic only in the description, so an excludeWords
    // rule has to hydrate to catch them.
    const blend = r() < 0.33 ? '80% Acrylic, 20% polyester' : `100% ${material}`;
    const sizeRaw = l.sizes[0] ?? pick(r, ['S', 'M', 'L', 'One size']);

    return {
      ...l,
      description: `Gorgeous ${material} coat in ${pick(r, COLORS)}. Composition: ${blend}. ` +
        `Measurements: pit to pit ${Math.round(45 + r() * 15)}cm. ${pick(r, CONDITIONS)} condition. No returns.`,
      sizeRaw,
      brand: pick(r, BRANDS),
      sizes: l.sizes.length ? l.sizes : normalizeSize(sizeRaw),
    };
  },
};
