import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../lib/db';
import { requireKey } from '../lib/auth';

const enc = (sortAt: string, id: string) => Buffer.from(`${sortAt}|${id}`).toString('base64url');
function dec(c: string): { sortAt: string; id: string } | null {
  const s = Buffer.from(c, 'base64url').toString();
  const i = s.indexOf('|');
  return i < 0 ? null : { sortAt: s.slice(0, i), id: s.slice(i + 1) };
}
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * GET /api/feed?search_id=&cursor=&limit=&since=
 *  - newest first, cursor-paginated
 *  - since=<ISO first_seen>: only listings first seen after that moment (for the "N new" pill)
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireKey(req, res)) return;
  if (req.method !== 'GET') return res.status(405).end();

  const limit = Math.min(Math.max(Number(one(req.query.limit)) || 30, 1), 100);
  const searchId = one(req.query.search_id);
  const cursorRaw = one(req.query.cursor);
  const since = one(req.query.since);

  const params: unknown[] = [];
  const where: string[] = [];
  let from = 'listings l';

  if (searchId) {
    params.push(searchId);
    from += ` join search_matches m on m.listing_id = l.id and m.search_id = $${params.length}::uuid`;
  } else {
    where.push('exists (select 1 from search_matches m where m.listing_id = l.id)');
  }
  if (cursorRaw) {
    const c = dec(cursorRaw);
    if (!c) return res.status(400).json({ error: 'bad cursor' });
    params.push(c.sortAt, c.id);
    where.push(`(l.sort_at, l.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
  }
  if (since) {
    params.push(since);
    where.push(`l.first_seen > $${params.length}::timestamptz`);
  }
  params.push(limit + 1);

  const rows = await sql.query(
    `select l.id, l.source, l.url, l.title, l.price, l.currency, l.size_raw, l.sizes, l.brand,
            l.condition, l.images, l.seller, l.posted_at, l.sort_at, l.first_seen
       from ${from}
       ${where.length ? 'where ' + where.join(' and ') : ''}
      order by l.sort_at desc, l.id desc
      limit $${params.length}`,
    params,
  );

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  const nextCursor = rows.length > limit && last ? enc(new Date(last.sort_at).toISOString(), last.id) : null;
  res.status(200).json({ items, nextCursor });
}
