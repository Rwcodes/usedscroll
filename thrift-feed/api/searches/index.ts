import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../lib/db';
import { requireKey } from '../../lib/auth';
import { SearchBody } from '../../lib/schema';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireKey(req, res)) return;

  if (req.method === 'GET') {
    const rows = await sql.query('select id, name, config, last_run_at, created_at from searches order by created_at');
    return res.status(200).json({ items: rows });
  }

  if (req.method === 'POST') {
    const parsed = SearchBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { name, config } = parsed.data;
    const rows = await sql.query('insert into searches (name, config) values ($1, $2::jsonb) returning *', [
      name,
      JSON.stringify(config),
    ]);
    return res.status(201).json(rows[0]);
  }

  res.status(405).end();
}
