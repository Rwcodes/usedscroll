create extension if not exists pgcrypto;

create table if not exists searches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  config jsonb not null,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists listings (
  id text primary key,                -- "<source>:<externalId>"
  source text not null,
  external_id text not null,
  url text not null,
  title text not null,
  description text,
  price numeric(12,2) not null,
  currency text not null,
  size_raw text,
  sizes text[] not null default '{}',
  brand text,
  condition text,
  images jsonb not null default '[]',
  seller text,
  posted_at timestamptz,
  sort_at timestamptz not null,       -- coalesce(posted_at, time we first saw it)
  first_seen timestamptz not null default now(),
  fingerprint text not null
);
create index if not exists listings_sort_idx on listings (sort_at desc, id desc);
create index if not exists listings_fp_idx on listings (fingerprint);

create table if not exists search_matches (
  search_id uuid not null references searches(id) on delete cascade,
  listing_id text not null references listings(id) on delete cascade,
  primary key (search_id, listing_id)
);
create index if not exists matches_listing_idx on search_matches (listing_id);

-- listings we already fetched details for and rejected, so we don't re-fetch them every run
create table if not exists rejected (
  search_id uuid not null references searches(id) on delete cascade,
  listing_id text not null,
  primary key (search_id, listing_id)
);

create table if not exists devices (
  token text primary key,
  created_at timestamptz not null default now()
);
