export const theme = {
  bg: '#0e0e10',
  card: '#1a1a1e',
  line: '#2a2a30',
  text: '#f2f2f4',
  dim: '#9a9aa4',
  accent: '#e9c46a',
  sources: {
    ebay: '#4b7bec',
    depop: '#e5467a',
    vinted: '#1aa37a',
    grailed: '#8a8a94',
    mock: '#6b5bd2',
  } as Record<string, string>,
};

export function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function money(price: number | string, currency: string): string {
  const n = typeof price === 'string' ? Number(price) : price;
  const symbol = { USD: '$', GBP: '£', EUR: '€' }[currency];
  const body = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return symbol ? `${symbol}${body}` : `${body} ${currency}`;
}
