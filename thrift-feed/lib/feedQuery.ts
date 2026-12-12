export interface FeedParams {
  limit: number;
  searchId?: string;
  cursor?: { sortAt: string; id: string };
  since?: string;
}

export const encodeCursor = (sortAt: string, id: string) =>
  Buffer.from(`${sortAt}|${id}`).toString('base64url');

export function decodeCursor(c: string): { sortAt: string; id: string } | null {
  let s: string;
  try {
    s = Buffer.from(c, 'base64url').toString();
  } catch {
    return null;
  }
  const i = s.indexOf('|');
  if (i < 0) return null;
  const sortAt = s.slice(0, i);
  const id = s.slice(i + 1);
  if (!id || Number.isNaN(Date.parse(sortAt))) return null;
  return { sortAt, id };
}

const COLUMNS = `l.id, l.source, l.url, l.title, l.price, l.currency, l.size_raw, l.sizes,
       l.brand, l.condition, l.images, l.seller, l.posted_at, l.sort_at, l.first_seen`;

/**
 * Keyset pagination on (sort_at desc, id desc). Fetches limit + 1 rows so the
 * caller can tell whether another page exists.
 */
export function buildFeedQuery(p: FeedParams): { text: string; params: unknown[] } {
  const params: unknown[] = [];
  const where: string[] = [];
  let from = 'listings l';

  if (p.searchId) {
    params.push(p.searchId);
    from += ` join search_matches m on m.listing_id = l.id and m.search_id = $${params.length}::uuid`;
  } else {
    // Combined feed: only listings that still match at least one saved search.
    where.push('exists (select 1 from search_matches m where m.listing_id = l.id)');
  }

  if (p.cursor) {
    params.push(p.cursor.sortAt, p.cursor.id);
    where.push(`(l.sort_at, l.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
  }

  if (p.since) {
    params.push(p.since);
    where.push(`l.first_seen > $${params.length}::timestamptz`);
  }

  params.push(p.limit + 1);

  const text =
    `select ${COLUMNS}\n  from ${from}\n` +
    (where.length ? ` where ${where.join('\n   and ')}\n` : '') +
    ` order by l.sort_at desc, l.id desc\n limit $${params.length}`;

  return { text, params };
}
