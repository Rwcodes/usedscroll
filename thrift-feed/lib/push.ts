import { sql } from './db';

export async function notify(searchName: string, count: number) {
  try {
    const rows = await sql.query('select token from devices');
    if (!rows.length) return;
    const messages = rows.map((r) => ({
      to: r.token,
      sound: 'default',
      title: searchName,
      body: `${count} new listing${count > 1 ? 's' : ''}`,
    }));
    for (let i = 0; i < messages.length; i += 100) {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(messages.slice(i, i + 100)),
      });
    }
  } catch (e) {
    console.error('push failed', e);
  }
}
