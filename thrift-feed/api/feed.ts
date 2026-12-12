import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../lib/db';
import { requireKey } from '../lib/auth';
import { buildFeedQuery, decodeCursor, encodeCursor } from '../lib/feedQuery';

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * GET /api/feed
 *   search_id  uuid of a saved search; omit for the combined feed
 *   cursor     nextCursor from a previous page
 *   limit      1-100, default 30
 *   since      ISO timestamp; returns only listings first seen after it
 *   count      "1" with `since` returns just { newCount } for the "N new" pill
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireKey(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'method not allowed' });

  const searchId = one(req.query.search_id);
  const since = one(req.query.since);
  const cursorRaw = one(req.query.cursor);
  const limit = Math.min(Math.max(Number(one(req.query.limit)) || 30, 1), 100);

  if (searchId && !/^[0-9a-f-]{36}$/i.test(searchId)) {
    return res.status(400).json({ error: 'bad search_id' });
  }
  if (since && Number.isNaN(Date.parse(since))) {
    return res.status(400).json({ error: 'bad since' });
  }

  let cursor;
  if (cursorRaw) {
    cursor = decodeCursor(cursorRaw) ?? undefined;
    if (!cursor) return res.status(400).json({ error: 'bad cursor' });
  }

  try {
    // Cheap unread badge: count only, no rows.
    if (one(req.query.count) === '1' && since) {
      const { text, params } = buildFeedQuery({ limit: 100, searchId, since });
      const rows = await sql.query(`select count(*)::int as n from (${text}) q`, params);
      return res.status(200).json({ newCount: rows[0]?.n ?? 0 });
    }

    const { text, params } = buildFeedQuery({ limit, searchId, cursor, since });
    const rows = await sql.query(text, params);

    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    const nextCursor =
      rows.length > limit && last ? encodeCursor(new Date(last.sort_at).toISOString(), last.id) : null;

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ items, nextCursor });
  } catch (e: any) {
    console.error('feed failed', e);
    res.status(500).json({ error: 'feed query failed' });
  }
}
