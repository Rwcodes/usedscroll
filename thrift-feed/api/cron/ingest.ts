import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runIngest } from '../../lib/ingest';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const bearer = req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`;
  const key = req.headers['x-api-key'] === process.env.API_KEY; // lets you trigger manually / from an external pinger
  if (!(process.env.CRON_SECRET && bearer) && !(process.env.API_KEY && key)) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const report = await runIngest();
  res.status(200).json({ ok: true, report });
}
