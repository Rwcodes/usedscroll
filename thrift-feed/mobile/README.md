# Thrift Feed — mobile app (Expo)

A single scrolling feed of the newest listings from your saved searches.

## Run it

1. `npm install`
2. Edit `app.json` -> `expo.extra`:
   - `apiUrl`: your Vercel deployment URL
   - `apiKey`: the same value as `API_KEY` on Vercel
3. `npx expo start`, then scan the QR code with Expo Go.

If the feed shows "Unauthorized", the two keys don't match.
If it shows "Nothing here yet", the database has no listings — create a search
and hit `/api/cron/ingest` (see the backend README).

## What's here

| File | Purpose |
|---|---|
| `App.tsx` | Entry point |
| `src/FeedScreen.tsx` | Feed: tabs, infinite scroll, pull-to-refresh, "N new" pill |
| `src/ListingCard.tsx` | One listing row |
| `src/api.ts` | Typed client for the Vercel API |
| `src/theme.ts` | Colors, `timeAgo`, `money` |

## How the feed behaves

- **Newest first**, paginated by cursor rather than page number, so items arriving
  mid-scroll can't cause duplicates or skips.
- **"N new" pill:** polls `/api/feed?count=1&since=…` every 60s and shows a tappable
  banner instead of shifting the list while you're reading. Tapping reloads and
  marks the arrivals with a NEW badge.
- **Tabs:** "All" is every saved search combined; each chip filters to one search.
- **Tapping a listing** opens the original page in an in-app browser. Buying happens
  on the source site.

## Not built yet

- Saved-search editor (create and edit searches from the phone; today use `curl`)
- Push notification registration (`POST /api/devices` exists on the backend)
- Favourites / hiding listings
