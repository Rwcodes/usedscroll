export type Source = 'ebay' | 'grailed' | 'vinted' | 'depop' | 'mock';

export interface Listing {
  id: string;                 // "<source>:<externalId>"
  source: Source;
  externalId: string;
  url: string;
  title: string;
  description: string | null; // null until hydrated
  price: number;
  currency: string;
  sizeRaw: string | null;
  sizes: string[];            // normalized: XXS, XS, S, M, L, XL, XXL
  brand: string | null;
  condition: string | null;
  images: string[];
  seller: string | null;
  postedAt: string | null;    // ISO
}

export interface SearchConfig {
  keywords: string[];         // each entry is run as its own query (OR)
  maxPrice?: number;
  minPrice?: number;
  currency: string;
  department?: 'womens' | 'mens';
  sizes?: string[];
  excludeWords?: string[];
  sources: Source[];
  strictSizes?: boolean;      // true: drop listings whose size can't be detected
}

export interface Adapter {
  source: Source;
  search(cfg: SearchConfig): Promise<Listing[]>;
  /** Fetch details (description, exact size) for one listing. */
  hydrate?(l: Listing): Promise<Listing>;
}
