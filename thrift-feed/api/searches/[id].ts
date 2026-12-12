import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../lib/db';
import { requireKey } from '../../lib/auth';
import { SearchBody } from '../../lib/schema';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireKey(req, res)) return;
  const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!id) return res.status(400).json({ error: 'missing id' });

  if (req.method === 'PUT') {
    const parsed = SearchBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { name, config } = parsed.data;

    // Rules changed: drop old matches, and reset last_run_at so the re-scan doesn't fire push alerts.
    await sql.query('delete from search_matches where search_id = $1::uuid', [id]);
    await sql.query('delete from rejected where search_id = $1::uuid', [id]);
    const rows = await sql.query(
      'update searches set name = $2, config = $3::jsonb, last_run_at = null where id = $1::uuid returning *',
      [id, name, JSON.stringify(config)],
    );
    return rows[0] ? res.status(200).json(rows[0]) : res.status(404).json({ error: 'not found' });
  }

  if (req.method === 'DELETE') {
    await sql.query('delete from searches where id = $1::uuid', [id]);
    return res.status(204).end();
  }

  res.status(405).end();
}
