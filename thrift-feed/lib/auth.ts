import type { VercelRequest, VercelResponse } from '@vercel/node';

export function requireKey(req: VercelRequest, res: VercelResponse): boolean {
  const key = process.env.API_KEY;
  if (!key || req.headers['x-api-key'] !== key) {
    res.status(401).json({ error: 'unauthorized' });
    return false;
  }
  return true;
}
