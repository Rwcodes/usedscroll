import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; apiKey?: string };
const BASE = (extra.apiUrl ?? '').replace(/\/$/, '');
const KEY = extra.apiKey ?? '';

export interface Listing {
  id: string;
  source: string;
  url: string;
  title: string;
  price: string | number;   // numeric comes back as a string from Postgres
  currency: string;
  size_raw: string | null;
  sizes: string[];
  brand: string | null;
  condition: string | null;
  images: string[];
  seller: string | null;
  posted_at: string | null;
  sort_at: string;
  first_seen: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  config: Record<string, unknown>;
  last_run_at: string | null;
}

async function get<T>(path: string): Promise<T> {
  if (!BASE) throw new Error('Set extra.apiUrl in app.json');
  const res = await fetch(`${BASE}${path}`, { headers: { 'x-api-key': KEY } });
  if (res.status === 401) throw new Error('Unauthorized — check extra.apiKey in app.json');
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

export function fetchFeed(opts: { searchId?: string; cursor?: string | null; limit?: number }) {
  const q = new URLSearchParams({ limit: String(opts.limit ?? 30) });
  if (opts.searchId) q.set('search_id', opts.searchId);
  if (opts.cursor) q.set('cursor', opts.cursor);
  return get<{ items: Listing[]; nextCursor: string | null }>(`/api/feed?${q}`);
}

export function fetchNewCount(since: string, searchId?: string) {
  const q = new URLSearchParams({ since, count: '1' });
  if (searchId) q.set('search_id', searchId);
  return get<{ newCount: number }>(`/api/feed?${q}`);
}

export function fetchSearches() {
  return get<{ items: SavedSearch[] }>('/api/searches');
}
