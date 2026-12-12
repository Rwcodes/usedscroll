import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../lib/db';
import { requireKey } from '../lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireKey(req, res)) return;
  if (req.method !== 'POST') return res.status(405).end();
  const token = req.body?.token;
  if (typeof token !== 'string' || !token.startsWith('ExponentPushToken')) {
    return res.status(400).json({ error: 'expected an Expo push token' });
  }
  await sql.query('insert into devices (token) values ($1) on conflict do nothing', [token]);
  res.status(201).json({ ok: true });
}
