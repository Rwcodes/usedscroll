import type { Listing, SearchConfig } from './types';
import { normalizeSize } from './sizes';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRegex = (w: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${esc(w.trim())}(?![\\p{L}\\p{N}])`, 'iu');

/**
 * Applies every saved-search rule. Safe to call before a listing is hydrated:
 * a missing description just means exclude-words are only checked against the title.
 */
export function passes(l: Listing, cfg: SearchConfig): boolean {
  // Only compare prices in the same currency (add FX conversion here later).
  if (l.currency === cfg.currency) {
    if (cfg.maxPrice != null && l.price > cfg.maxPrice) return false;
    if (cfg.minPrice != null && l.price < cfg.minPrice) return false;
  }

  const text = `${l.title}\n${l.description ?? ''}`;
  for (const w of cfg.excludeWords ?? []) {
    if (w.trim() && wordRegex(w).test(text)) return false;
  }

  if (cfg.sizes?.length) {
    const wanted = cfg.sizes.flatMap(normalizeSize);
    if (l.sizes.length) {
      if (!l.sizes.some((s) => wanted.includes(s))) return false;
    } else if (cfg.strictSizes) {
      return false;
    }
  }
  return true;
}
