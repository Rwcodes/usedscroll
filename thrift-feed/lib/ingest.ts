import { createHash } from 'crypto';
import { sql } from './db';
import { adapters } from './adapters';
import { passes } from './filter';
import { notify } from './push';
import type { Adapter, Listing, SearchConfig } from './types';

const MAX_HYDRATE_PER_SOURCE = 15; // bounds time spent on per-listing detail calls

const fingerprint = (l: Listing) =>
  createHash('sha1').update(`${l.title.toLowerCase().trim()}|${l.images[0] ?? ''}|${l.price}`).digest('hex');

const needsDetail = (cfg: SearchConfig) => !!(cfg.excludeWords?.length || cfg.sizes?.length);

async function insertListing(l: Listing, fp: string) {
  await sql.query(
    `insert into listings (id, source, external_id, url, title, description, price, currency,
       size_raw, sizes, brand, condition, images, seller, posted_at, sort_at, fingerprint)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::text[],$11,$12,$13::jsonb,$14,$15,$16,$17)
     on conflict (id) do nothing`,
    [
      l.id, l.source, l.externalId, l.url, l.title, l.description, l.price, l.currency,
      l.sizeRaw, l.sizes, l.brand, l.condition, JSON.stringify(l.images), l.seller,
      l.postedAt, l.postedAt ?? new Date().toISOString(), fp,
    ],
  );
}

async function store(searchId: string, cfg: SearchConfig, a: Adapter, fetched: Listing[]): Promise<number> {
  // Phase 1: cheap filters on search-result data only.
  const candidates = fetched.filter((l) => passes(l, cfg));
  if (!candidates.length) return 0;

  const fps = candidates.map(fingerprint);
  const ids = candidates.map((l) => l.id);

  const [existing, rejectedRows] = await Promise.all([
    sql.query(
      'select id, fingerprint, description, sizes from listings where id = any($1::text[]) or fingerprint = any($2::text[])',
      [ids, fps],
    ),
    sql.query('select listing_id from rejected where search_id = $1::uuid and listing_id = any($2::text[])', [searchId, ids]),
  ]);
  const byId = new Map(existing.map((r) => [r.id as string, r]));
  const byFp = new Map(existing.map((r) => [r.fingerprint as string, r]));
  const rejected = new Set(rejectedRows.map((r) => r.listing_id as string));

  const linked: string[] = [];
  const newRejects: string[] = [];
  const seenFp = new Set<string>();
  let added = 0;
  let hydrated = 0;

  for (let i = 0; i < candidates.length; i++) {
    const l = candidates[i];
    const fp = fps[i];
    if (rejected.has(l.id)) continue;

    // Already stored (same id, or same fingerprint) -> just link, after re-checking with the stored details.
    const row = byId.get(l.id) ?? byFp.get(fp);
    if (row) {
      const merged = { ...l, description: row.description ?? l.description, sizes: row.sizes?.length ? row.sizes : l.sizes };
      if (passes(merged, cfg)) linked.push(row.id);
      else newRejects.push(l.id);
      continue;
    }
    if (seenFp.has(fp)) continue;
    seenFp.add(fp);

    let full = l;
    if (a.hydrate && needsDetail(cfg)) {
      if (hydrated >= MAX_HYDRATE_PER_SOURCE) continue; // picked up next run
      hydrated++;
      try {
        full = await a.hydrate(l);
      } catch (e) {
        console.error(`hydrate failed for ${l.id}`, e);
        continue;
      }
      if (!passes(full, cfg)) {
        newRejects.push(l.id);
        continue;
      }
    }

    await insertListing(full, fp);
    linked.push(full.id);
    added++;
  }

  if (linked.length) {
    await sql.query(
      'insert into search_matches (search_id, listing_id) select $1::uuid, unnest($2::text[]) on conflict do nothing',
      [searchId, linked],
    );
  }
  if (newRejects.length) {
    await sql.query(
      'insert into rejected (search_id, listing_id) select $1::uuid, unnest($2::text[]) on conflict do nothing',
      [searchId, newRejects],
    );
  }
  return added;
}

export async function runIngest() {
  const searches = await sql.query('select id, name, config, last_run_at from searches');
  const report: { search: string; added: number; errors: string[] }[] = [];

  for (const s of searches) {
    const cfg = s.config as SearchConfig;
    const entry = { search: s.name as string, added: 0, errors: [] as string[] };
    const active = cfg.sources.map((src) => adapters[src]).filter(Boolean);

    const settled = await Promise.allSettled(active.map((a) => a.search(cfg)));
    for (let i = 0; i < settled.length; i++) {
      const r = settled[i];
      if (r.status === 'rejected') {
        entry.errors.push(`${active[i].source}: ${r.reason?.message ?? r.reason}`);
        continue;
      }
      try {
        entry.added += await store(s.id, cfg, active[i], r.value);
      } catch (e: any) {
        entry.errors.push(`${active[i].source}: ${e?.message ?? e}`);
      }
    }

    await sql.query('update searches set last_run_at = now() where id = $1::uuid', [s.id]);
    // Skip pushes on a search's first run so the initial backlog doesn't spam the phone.
    if (entry.added > 0 && s.last_run_at) await notify(s.name, entry.added);
    report.push(entry);
  }
  return report;
}
