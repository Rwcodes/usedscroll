# Thrift feed backend (Vercel)

Serverless API + cron ingestion for a used-clothing aggregator.
Stack: Vercel Functions (TypeScript), Neon Postgres, Vercel Cron, Expo push.

## Deploy

1. `npm install`
2. Push to GitHub and import the repo in Vercel (or run `npx vercel`).
3. In the Vercel dashboard: **Storage -> Neon (Marketplace)** and connect it to the project. This sets `DATABASE_URL`.
4. Apply the schema, either by pasting `schema.sql` into the Neon SQL editor, or by running it locally:
   ```bash
   npx vercel link          # once, to connect the folder to the project
   npx vercel env pull .env # writes DATABASE_URL into .env
   npm run db:push          # node --env-file=.env scripts/migrate.mjs
   ```
   `node scripts/migrate.mjs --dry` prints the statements without touching the database.
   Every statement uses `IF NOT EXISTS`, so re-running is safe.
5. Add env vars (see `.env.example`): `API_KEY`, `CRON_SECRET`, `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`.
   Get eBay keys at developer.ebay.com (use the **Production** keyset).
6. Redeploy.

## Developing without eBay keys

A `mock` source generates realistic listings so the feed, filters and pagination
can be built before any API approval comes through. It behaves like a real
adapter: search results carry no description, and `hydrate()` reveals one
(roughly a third mention acrylic, so exclude-words get a real workout).

```bash
# a search backed by fake data
curl -X POST https://YOUR-APP.vercel.app/api/searches \
  -H "x-api-key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"name":"Fur coats (mock)","config":{"keywords":["fur coat","faux fur coat"],
       "maxPrice":80,"currency":"USD","sizes":["S","M"],
       "excludeWords":["acrylic"],"sources":["mock"]}}'

curl -H "x-api-key: $API_KEY" https://YOUR-APP.vercel.app/api/cron/ingest
```

Each ingest run adds a fresh batch, so repeat the cron call a few times to build
up a scrollable feed. Swap `"sources":["mock"]` for `["ebay"]` once your keys arrive.

## Create your fur coat search

```bash
curl -X POST https://YOUR-APP.vercel.app/api/searches \
  -H "x-api-key: $API_KEY" -H "Content-Type: application/json" \
  -d '{
    "name": "Fur coats",
    "config": {
      "keywords": ["fur coat", "faux fur coat"],
      "maxPrice": 80,
      "currency": "USD",
      "department": "womens",
      "sizes": ["S", "M"],
      "excludeWords": ["acrylic"],
      "sources": ["ebay"]
    }
  }'
```

Trigger an ingest by hand (instead of waiting for cron):

```bash
curl -H "x-api-key: $API_KEY" https://YOUR-APP.vercel.app/api/cron/ingest
```

## Endpoints (all need the `x-api-key` header)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/feed?search_id=&cursor=&limit=&since=` | Newest first. `nextCursor` is null at the end. `since` (ISO of a `first_seen`) returns only newer items. Add `count=1` for just `{ newCount }`. |
| GET / POST | `/api/searches` | List / create |
| PUT / DELETE | `/api/searches/:id` | Edit (re-scans, no push on that first pass) / delete |
| POST | `/api/devices` | Body `{ "token": "ExponentPushToken[...]" }` |
| GET | `/api/cron/ingest` | Runs one ingest cycle. Accepts the cron bearer secret or `x-api-key`. |

## Mobile app

`mobile/` holds the Expo app that consumes this API. See `mobile/README.md`.

## How filtering works

1. Adapter returns search results (title, price, size guess from the title).
2. Cheap pass: price, exclude-words on title, size if detectable.
3. For listings not seen before, `hydrate()` fetches the full description and exact size, then the full filter runs again (this is where "no Acrylic" in the description gets caught).
4. Survivors are stored and linked to the search. Rejected ones are remembered so they aren't re-fetched.

`strictSizes: true` drops listings whose size can't be determined; the default keeps them.

## Limits to know about

- **Cron frequency:** Vercel Hobby only allows cron jobs that run once per day, and a deploy with `*/15 * * * *` will be rejected. On Hobby, change the schedule in `vercel.json` to something like `0 8 * * *`, or leave cron out and have a free external pinger (cron-job.org, GitHub Actions) call `/api/cron/ingest` with the `x-api-key` header every 15 min. Pro allows per-minute schedules.
- **Function time:** one ingest run must finish inside `maxDuration` (60s set here). Many searches or sources may need splitting across runs.
- **Depop / Vinted / Grailed:** adapters are stubs. These sites have no public API, and Vercel's datacenter IPs are commonly blocked by them, so a home server or a small VPS may be a better host for those adapters than Vercel.
- **Dedupe:** the fingerprint (title + first image URL + price) catches repeats within a site. Cross-site duplicates mostly won't match because image URLs differ.
- **Currency:** price filters only apply when the listing's currency equals the search currency. Add FX conversion in `lib/filter.ts`.
